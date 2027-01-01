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
  EXPORT_FOLDER,
  EXPORT_ELSEWHERE,
  EXPORT_RUN,
  HELD,
  NO_SPACE,
  SESSION_EXPORT_FOLDER,
  WRITTEN,
} from "../../../../src/renderer/gallery/export/export-fixture.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import {
  createExportStandIns,
  resetRoomStores,
  type ExportStandInOptions,
} from "../../../../src/renderer/platform/index.ts";
import type {
  ExportRun,
  LastSessionExport,
  SessionExportOutcomeWithoutStartDefaults,
} from "../../../../src/shared/api/index.ts";
import { click, closeApps, getShowInFolderName, openApp, settle } from "../../shell/shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

const CURRENT_EXPORT = CURRENT_OVERVIEW!.lastExport!;
const CANCELLED: SessionExportOutcomeWithoutStartDefaults = {
  outcomeKind: "cancelled",
  exportFiles: createExportFiles(3, "failed"),
  targetExportFolder: EXPORT_FOLDER,
};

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

  it("names each group of video settings, without the explanation behind its caption", async () => {
    await openRoom({});
    const groupNames = [...document.querySelectorAll("main li fieldset > legend")].map((legend) => legend.textContent);
    expect(groupNames).toEqual(["Auflösung", "Bilder je Sekunde", "Qualität", "Schnitt"]);
  });

  it("keeps every video setting chosen while several are being saved, and takes back only the one that fails", async () => {
    // Given: the main process answers each change when the test says so
    const answers: { save: () => void; fail: () => void }[] = [];
    await openRoom({}, (stand) => ({
      setProjectExportDefaults: (patch) =>
        new Promise((resolve, reject) => {
          answers.push({
            save: () => resolve(stand.setProjectExportDefaults(patch)),
            fail: () => reject(createWireError("main/project.noProject", {})),
          });
        }),
    }));
    const getSettings = () =>
      [...document.querySelectorAll<HTMLElement>('main li [role="radiogroup"]')]
        .slice(0, 3)
        .map((group) => group.querySelector("input:checked")?.closest("label")?.textContent);
    const choose = (label: string) =>
      click(
        [...document.querySelectorAll<HTMLElement>("main li [role=radiogroup] label")]
          .find((choice) => choice.textContent === label)
          ?.querySelector("input"),
      );
    const answer = (callIndex: number, outcome: "save" | "fail") =>
      act(async () => {
        answers[callIndex]?.[outcome]();
        await settle();
      });
    expect(getSettings()).toEqual(["720p", "25", "Ausgewogen"]);

    // When: three settings are changed faster than the first change is saved
    await choose("1080p");
    await choose("30");
    await choose("Hoch");
    // Then: none of them jumps back
    expect(getSettings()).toEqual(["1080p", "30", "Hoch"]);

    // When: the first is saved, the second fails, the third is still on its way
    await answer(0, "save");
    await answer(1, "fail");
    // Then
    expect(getSettings()).toEqual(["1080p", "25", "Hoch"]);

    // When: the third is saved
    await answer(2, "save");
    // Then
    expect(getSettings()).toEqual(["1080p", "25", "Hoch"]);
  });

  it("locks everything while the export runs", async () => {
    await openRoom({ exportRun: EXPORT_RUN });
    expect(getBoxes()).toHaveLength(0);
    expect(getRow("Montagevideo")?.querySelector("button[aria-expanded]")).toBeNull();
    expect(getButton("Ausgabeordner ändern…")?.disabled).toBe(true);
  });

  it("leaves the files of this session open to change while another session, started from here, is exported", async () => {
    // Given: the main process answers an export only at its end
    let announceExportRun: (exportRun: ExportRun | null) => void = () => {};
    const otherSession = PROJECT.sessions.find((session) => session.id !== SESSION_ID)!;
    await openRoom({}, () => ({
      onExportRun: (listener) => {
        announceExportRun = listener;
        return () => {};
      },
      exportSession: () => new Promise(() => {}),
    }));
    // When: an export was asked for, Then: until it runs nothing can be changed
    await click(getButton("Ausgeben"));
    expect(getBoxes().filter((box) => !box.disabled && box.getAttribute("aria-disabled") !== "true")).toHaveLength(0);
    // When: it runs, and the room shows a session it is not about
    await act(async () => {
      announceExportRun({ ...EXPORT_RUN, sessionId: otherSession.id });
      await settle();
    });
    // Then: the files can be chosen like the video settings beside them; only another export cannot start
    expect(getBoxes().filter((box) => !box.disabled && box.getAttribute("aria-disabled") !== "true")).toHaveLength(8);
    expect(getButton("Ausgeben")?.disabled).toBe(true);
  });

  it("offers “Erneut ausgeben” once a choice after an export differs from what lies in the folder", async () => {
    // Given: a current export; the main process compares it with the defaults
    const getLastExport = (isReadmeChosen: boolean): LastSessionExport => ({
      ...CURRENT_EXPORT,
      staleReasons: isReadmeChosen
        ? []
        : [{ staleReasonKind: "settingChanged", settingKey: "readme", before: true, now: false }],
    });
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW, sessionExportOutcome: WRITTEN }, (stand) => ({
      getSessionExportOverview: async () => {
        const { readme } = await stand.getProjectExportDefaults();
        const overview = await stand.getSessionExportOverview(SESSION_ID);
        return {
          ...overview,
          lastExport: getLastExport(readme),
          plannedExportFiles: overview.plannedExportFiles.map((file) =>
            file.exportFileKind === "readme" && !readme
              ? { ...file, isChosen: false, nextAction: "remove" as const }
              : file,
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
    const { plannedExportFiles } = CURRENT_OVERVIEW as { plannedExportFiles: { exportFileKind: string }[] };
    await openRoom({
      sessionExportOutcome: { ...CANCELLED, exportFiles: createExportFiles(6, "failed") },
      projectExportDefaults: { readme: false },
      sessionExportOverview: {
        plannedExportFiles: plannedExportFiles.map((file) =>
          file.exportFileKind === "readme" ? { ...file, isChosen: false, nextAction: "remove" } : file,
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
    const showSessionExportFolder = vi.fn(async () => true);
    await openRoom({ sessionExportOverview: { lastExport: null, lastExportElsewhere: EXPORT_ELSEWHERE } }, () => ({
      showSessionExportFolder,
    }));
    expect(getMainText()).toContain("In diesen Ordner noch nicht ausgegeben.");
    expect(getMainText()).toContain(EXPORT_ELSEWHERE.folder);
    expect(getButton("Ausgeben")?.disabled).toBe(false);
    expect(getBoxes()).toHaveLength(11);
    await click(getButton("Diesen Ordner zeigen"));
    expect(showSessionExportFolder).toHaveBeenCalledWith(SESSION_ID, EXPORT_ELSEWHERE.folder);
  });

  it("says what it deletes in a folder that holds an export the project does not remember", async () => {
    // Given: Feldspur's files are in the folder without a record, for example from before it kept one per folder
    const { plannedExportFiles } = CURRENT_OVERVIEW as { plannedExportFiles: { exportFileKind: string }[] };
    await openRoom({
      projectExportDefaults: { readme: false },
      sessionExportOverview: {
        lastExport: null,
        lastExportElsewhere: EXPORT_ELSEWHERE,
        plannedExportFiles: plannedExportFiles.map((file) =>
          file.exportFileKind === "readme"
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
    "leaves an export that stopped behind ($sessionExportOutcome.outcomeKind)",
    async ({ sessionExportOutcome }) => {
      // Given: an export into the first folder stopped
      await openRoom({ sessionExportOutcome }, (stand) => ({
        chooseExportFolder: () => stand.setProjectExportDefaults({ exportFolder: "/Volumes/Neu" }),
      }));
      expect(getMainText()).not.toContain("Noch nicht ausgegeben.");
      // When
      await click(getButton("Ausgabeordner ändern…"));
      await act(settle);
      // Then
      expect(getMainText()).toContain("Noch nicht ausgegeben.");
    },
  );

  it.each`
    outcomeKind    | sessionExportOutcome | heading                                     | mainButton                                | lastButton
    ${"failed"}    | ${NO_SPACE}          | ${"Die Ausgabe ist nicht fertig geworden."} | ${"Einmalig in anderen Ordner ausgeben…"} | ${"Abbrechen"}
    ${"cancelled"} | ${CANCELLED}         | ${"Ausgabe abgebrochen."}                   | ${"Erneut ausgeben"}                      | ${"Verstanden"}
    ${"held"}      | ${HELD}              | ${"Die Ausgabe hält an."}                   | ${null}                                   | ${"Abbrechen"}
  `(
    "closes the card of a $outcomeKind export with “$lastButton”, the last of its buttons, not with a cross",
    async ({ sessionExportOutcome, heading, mainButton, lastButton }) => {
      await openRoom({ sessionExportOutcome });
      expect(getMainText()).toContain(heading);
      // Then: no cross, the way on comes first, the closing button last and never as the main button
      expect(document.querySelector('main aside button[aria-label="Schließen"]')).toBeNull();
      const cardButtonTexts = getCardButtonTexts();
      if (mainButton !== null) expect(cardButtonTexts[0]).toBe(mainButton);
      expect(cardButtonTexts.at(-1)).toBe(lastButton);
      // When
      await click(getButton(lastButton));
      await act(settle);
      // Then
      expect(getMainText()).not.toContain(heading);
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
    expect(exportSession).toHaveBeenCalledWith(SESSION_ID, { targetExportFolder: EXPORT_FOLDER, overrides: undefined });
  });

  it("shows an export into another folder this one time until the card is closed", async () => {
    // Given: the export folder holds nothing, the export went elsewhere
    await openRoom({
      sessionExportOverview: { ...CURRENT_OVERVIEW, lastExport: null, lastExportElsewhere: EXPORT_ELSEWHERE },
      sessionExportOutcome: { ...WRITTEN, folder: EXPORT_ELSEWHERE.folder },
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
    const showSessionExportFolder = vi.fn(async () => true);
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW }, () => ({ showSessionExportFolder }));
    await click(getButton("Ordner zeigen"));
    expect(showSessionExportFolder).toHaveBeenCalledWith(SESSION_ID, SESSION_EXPORT_FOLDER);
  });
});

describe("“Einmalig in anderen Ordner ausgeben…”", () => {
  const OTHER_FOLDER = "/Volumes/USB";

  it("starts nothing, shows the folder, leaves the choice open and exports there with “Ausgeben”", async () => {
    // Given
    const exportSession = vi.fn(async () => null);
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW, chosenOneTimeExportFolder: OTHER_FOLDER }, () => ({
      exportSession,
    }));
    // When
    await click(getButton("Einmalig in anderen Ordner ausgeben…"));
    await act(settle);
    // Then: nothing has started, the room is about the other folder
    expect(exportSession).not.toHaveBeenCalled();
    expect(getMainText()).toContain("Einmalig in einen anderen Ordner");
    expect(getMainText()).toContain(OTHER_FOLDER);
    expect(document.activeElement?.textContent).toBe("Einmalig in einen anderen Ordner");
    // And: files can still be chosen
    await click(getRow("LIESMICH")?.querySelector("input"));
    await act(settle);
    expect(getRow("LIESMICH")?.querySelector("input")?.checked).toBe(false);
    // When, Then
    await click(getButton("Ausgeben"));
    expect(exportSession).toHaveBeenCalledExactlyOnceWith(SESSION_ID, { targetExportFolder: OTHER_FOLDER });
  });

  it("goes back to the export folder without having written anything", async () => {
    // Given
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW, chosenOneTimeExportFolder: OTHER_FOLDER });
    await click(getButton("Einmalig in anderen Ordner ausgeben…"));
    await act(settle);
    // When
    await click(getButton("Doch in den Ausgabeordner"));
    await act(settle);
    // Then
    expect(getMainText()).toContain("Der Ordner steht.");
    expect(getMainText()).not.toContain(OTHER_FOLDER);
    expect(getButton("Ausgabeordner ändern…")?.disabled).toBe(false);
  });

  it("says so when the chosen folder is the export folder already", async () => {
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW, chosenOneTimeExportFolder: EXPORT_FOLDER });
    await click(getButton("Einmalig in anderen Ordner ausgeben…"));
    await act(settle);
    expect(getMainText()).toContain("Der Ordner steht.");
    expect(document.body.textContent).toContain("Das ist schon dein Ausgabeordner.");
  });

  it("takes the same way out of a failed export", async () => {
    // Given: no space in the export folder
    const exportSession = vi.fn(async () => null);
    await openRoom({ sessionExportOutcome: NO_SPACE, chosenOneTimeExportFolder: OTHER_FOLDER }, () => ({
      exportSession,
    }));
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
      sessionExportOverview: { oneTimeExportFolder: OTHER_FOLDER },
      sessionExportOutcome: {
        ...NO_SPACE,
        targetExportFolder: OTHER_FOLDER,
      } as SessionExportOutcomeWithoutStartDefaults,
      chosenOneTimeExportFolder: OTHER_FOLDER,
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
        oneTimeExportFolder: isDismissed ? OTHER_FOLDER : null,
      }),
      dismissSessionExportOutcome: async () => void (isDismissed = true),
    }));
    expect(getMainText()).toContain("Die Ausgabe ist nicht fertig geworden.");
    // When: the card is closed with “Abbrechen”, its last button; it has no cross
    expect(document.querySelector('main aside button[aria-label="Schließen"]')).toBeNull();
    expect(getCardButtonTexts().at(-1)).toBe("Abbrechen");
    await click(getButton("Abbrechen"));
    await act(settle);
    // Then
    expect(getMainText()).toContain("Einmalig in einen anderen Ordner");
  });

  it("says after a failure there which folder it is about, and offers the way back", async () => {
    await openRoom({
      sessionExportOverview: { oneTimeExportFolder: OTHER_FOLDER },
      sessionExportOutcome: { ...CANCELLED, targetExportFolder: OTHER_FOLDER },
    });
    expect(getMainText()).toContain("Ausgabe abgebrochen.");
    expect(getMainText()).toContain("Einmaliger Ordner");
    expect(getButton("Doch in den Ausgabeordner")?.disabled).toBe(false);
  });
});

describe("“Prüfsummen einer Ausgabe prüfen…”", () => {
  const WITHOUT_CHECKSUM_LIST: LastSessionExport = {
    ...CURRENT_EXPORT,
    exportFileKindsInFolder: CURRENT_EXPORT.exportFileKindsInFolder.filter(
      (exportFileKind) => exportFileKind !== "checksumList",
    ),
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
    { state: "into another folder", options: { sessionExportOverview: { oneTimeExportFolder: "/Volumes/USB" } } },
  ])("can always be clicked: $state", async ({ options }) => {
    const checkExportFolder = vi.fn(async () => null);
    await openRoom(options, () => ({ checkExportFolder }));
    await click(getButton("Prüfsummen einer Ausgabe prüfen…"));
    expect(checkExportFolder).toHaveBeenCalledOnce();
  });
});

describe("a session whose date still waits for the material", () => {
  it("cannot be exported, says why, and names no folder after a day nobody knows", async () => {
    // Given: typed times of day, but no file that says which day it was
    await openRoom({
      sessionExportOverview: {
        exportability: "dateMissing",
        sessionExportFolder: { parentFolder: EXPORT_FOLDER, folderName: null },
      },
    });
    // Then
    expect(getMainText()).toContain(
      "Feldspur weiß noch nicht, von welchem Tag dieser Einsatz ist: Keine Datei nennt ein Datum, und eine eingetippte Uhrzeit sagt nur, wie spät es war.",
    );
    expect(getMainText()).toContain("Der Ordnername folgt mit dem Datum.");
    expect(getButton("Ausgeben")).toBeUndefined();

    // When: the button of the card is pressed
    await click(getButton("Einsatzdaten…"));
    // Then: the dialog opens in which the date can be typed
    expect(document.querySelector('dialog[open] input[type="date"]')).not.toBeNull();
  });
});

describe("a file in the folder that stops the export", () => {
  const createFailure = (pathToFix: string | null): SessionExportOutcomeWithoutStartDefaults => ({
    outcomeKind: "failed",
    error: createWireError("media/export.foreignFileInFolder", {
      folderName: "2026-09-14_Wochenmarkt",
      fileName: "LIESMICH.html",
    }),
    exportFiles: [],
    targetExportFolder: EXPORT_FOLDER,
    missingBytes: null,
    pathToFix,
  });

  it("can be shown in the file manager before trying again", async () => {
    const showPathToFix = vi.fn(async () => true);
    await openRoom({ sessionExportOutcome: createFailure(`${SESSION_EXPORT_FOLDER}/LIESMICH.html`) }, () => ({
      showPathToFix,
    }));
    await click(getButton(getShowInFolderName()));
    // Only the session is named: which path that is, the main process knows itself.
    expect(showPathToFix).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(getButton("Erneut versuchen")?.disabled).toBe(false);
  });

  it("offers nothing to show where the main process knows no path", async () => {
    await openRoom({ sessionExportOutcome: createFailure(null) });
    expect(getButton(getShowInFolderName())).toBeUndefined();
  });
});

/** Opens the room; `more` replaces calls of the stand-ins and gets them, for calls that build on another. */
async function openRoom(
  options: ExportStandInOptions,
  more: (stand: ReturnType<typeof createExportStandIns>) => Parameters<typeof openApp>[2] = () => ({}),
) {
  const stand = createExportStandIns(options);
  await openApp(`/session/${SESSION_ID}/export`, PROJECT, {
    getSession: async () => SESSION_VIEW,
    ...stand,
    ...more(stand),
  });
  await act(settle);
}
function getMainText() {
  return document.querySelector("main")!.textContent.replace(/\s/g, " ");
}
/** The texts of the buttons of the status card, in their order from the top. */
function getCardButtonTexts() {
  return [...document.querySelectorAll("main aside section button")].map((button) => button.textContent);
}
function getButton(text: string) {
  return [...document.querySelectorAll<HTMLButtonElement>("main button")].find((button) => button.textContent === text);
}
function getBoxes() {
  return [...document.querySelectorAll<HTMLInputElement>('main li input[type="checkbox"]')];
}
function getRow(name: string) {
  return [...document.querySelectorAll("main li")].find((row) => row.querySelector("strong")?.textContent === name);
}

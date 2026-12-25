// @vitest-environment happy-dom
/**
 * The room “Ausgabe” (`apps/desktop/src/renderer/rooms/export`) at the end of an export: the main process says that the
 * run is over and answers how it ended, but what lies in the folder now it says only a moment later.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { CURRENT_OVERVIEW, EXPORT_FOLDER, EXPORT_RUN, WRITTEN } from "../src/renderer/gallery/export-fixture.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { createExportStandIns, resetRoomStores } from "../src/renderer/platform/index.ts";
import type { ExportRun, SessionExportOutcome, SessionExportOverview } from "../src/shared/api.ts";
import { click, closeApps, openApp, settle } from "./shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

const getMainText = () => document.querySelector("main")!.textContent.replace(/\s/g, " ");
const getButton = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("main button")].find((button) => button.textContent === text);

describe("the end of an export", () => {
  it("keeps the running card until the folder is known anew, then gives “Der Ordner steht.” the focus", async () => {
    // Given: a session that was never exported; the main process answers the overview late once the export is over
    const stand = createExportStandIns();
    const startDefaults = { exportFolder: EXPORT_FOLDER, videoHeight: 720 };
    let announceExportRun: (exportRun: ExportRun | null) => void = () => {};
    let answerExport: (sessionExportOutcome: SessionExportOutcome) => void = () => {};
    let answerOverview: (sessionExportOverview: SessionExportOverview) => void = () => {};
    let isExportOver = false;
    await openApp(`/session/${SESSION_ID}/export`, PROJECT, {
      getSession: async () => VIEW,
      ...stand,
      onExportRun: (listener) => {
        announceExportRun = listener;
        return () => {};
      },
      exportSession: () => new Promise((resolve) => (answerExport = resolve)),
      getSessionExportOverview: (sessionId) =>
        isExportOver ? new Promise((resolve) => (answerOverview = resolve)) : stand.getSessionExportOverview(sessionId),
    });
    await act(settle);
    await click(getButton("Ausgeben"));
    await act(async () => {
      announceExportRun(EXPORT_RUN);
      await settle();
    });
    expect(document.activeElement?.textContent).toBe("Ausgabe läuft");

    // When: the run is over and the export answered, but not yet what lies in the folder now
    isExportOver = true;
    await act(async () => {
      announceExportRun(null);
      answerExport({ ...WRITTEN, startDefaults });
      await settle();
    });
    // Then: the room does not fall back to what it knew before the export
    expect(getMainText()).toContain("Ausgabe läuft");
    expect(getMainText()).not.toContain("Noch nicht ausgegeben.");
    expect(getButton("Ausgeben")).toBeUndefined();

    // When: the overview is there
    const currentOverview = { ...(await stand.getSessionExportOverview(SESSION_ID)), ...CURRENT_OVERVIEW };
    await act(async () => {
      answerOverview(currentOverview);
      await settle();
    });
    // Then: the card of the finished export stands and has the focus
    expect(getMainText()).not.toContain("Ausgabe läuft");
    expect(document.activeElement?.textContent).toBe("Der Ordner steht.");
  });
});

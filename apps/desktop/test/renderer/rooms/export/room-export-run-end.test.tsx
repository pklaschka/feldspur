// @vitest-environment happy-dom
/**
 * The room “Ausgabe” (`apps/desktop/src/renderer/rooms/export`) at the end of an export: the main process says that the
 * run is over and answers how it ended, but only a moment later does it say what is in the folder now.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  CURRENT_OVERVIEW,
  EXPORT_FOLDER,
  EXPORT_RUN,
  WRITTEN,
} from "../../../../src/renderer/gallery/export/export-fixture.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { createExportStandIns, resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import type { ExportRun, SessionExportOutcome, SessionExportOverview } from "../../../../src/shared/api/index.ts";
import { click, closeApps, openApp, settle, settleAfter } from "../../shell/shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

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
      getSession: async () => SESSION_VIEW,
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

    // When: the run is over and the export answered, but not yet what is in the folder now
    isExportOver = true;
    await act(async () => {
      announceExportRun(null);
      answerExport({ ...WRITTEN, outcomeId: "outcome-1", startDefaults });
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
    // Then: the card of the finished export is shown and has the focus
    expect(getMainText()).not.toContain("Ausgabe läuft");
    expect(document.activeElement?.textContent).toBe("Der Ordner steht.");
  });

  it("shows how the export stopped at once on coming back to a room left during it", async () => {
    // Given: a running export, and the person goes to another room
    const stand = createExportStandIns({
      sessionExportOutcome: { outcomeKind: "cancelled", exportFiles: [], targetExportFolder: EXPORT_FOLDER },
    });
    let announceExportRun: (exportRun: ExportRun | null) => void = () => {};
    let answerExport: () => void = () => {};
    let isExportOver = false;
    let isOverviewHeldBack = false;
    const { history } = await openApp(`/session/${SESSION_ID}/export`, PROJECT, {
      getSession: async () => SESSION_VIEW,
      ...stand,
      // Until the export ends there is no outcome.
      getSessionExportOutcome: async () => null,
      onExportRun: (listener) => {
        announceExportRun = listener;
        return () => {};
      },
      exportSession: async (sessionId, request) => {
        await new Promise<void>((resolve) => (answerExport = resolve));
        return stand.exportSession(sessionId, request);
      },
      getSessionExportOverview: async (sessionId) => {
        if (isOverviewHeldBack) return new Promise(() => {});
        return {
          ...(await stand.getSessionExportOverview(sessionId)),
          ...(isExportOver ? {} : { outcomeMatch: null }),
        };
      },
    });
    await act(settle);
    await click(getButton("Ausgeben"));
    await settleAfter(() => announceExportRun(EXPORT_RUN));
    await settleAfter(() => history.push(`/session/${SESSION_ID}/material`));
    // When: it is cancelled meanwhile
    isExportOver = true;
    await settleAfter(() => {
      announceExportRun(null);
      answerExport();
    });
    // And: the person comes back, and the main process has not answered the room's own question yet
    isOverviewHeldBack = true;
    await settleAfter(() => history.push(`/session/${SESSION_ID}/export`));
    // Then
    expect(getMainText()).toContain("abgebrochen");
    expect(getMainText()).not.toContain("Noch nicht ausgegeben.");
  });
});

function getMainText() {
  return document.querySelector("main")!.textContent.replace(/\s/g, " ");
}
function getButton(text: string) {
  return [...document.querySelectorAll<HTMLButtonElement>("main button")].find((button) => button.textContent === text);
}

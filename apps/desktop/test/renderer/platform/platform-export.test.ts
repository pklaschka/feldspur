// @vitest-environment happy-dom
/**
 * What `platform` keeps about the export in the TanStack Query cache (`export.ts`, `projectExportDefaults.ts`,
 * `exportRun.ts`, `exportFolderCheck.ts`): what is asked for again after a change and after a run, and what stays.
 * The stand-ins of `mockExport.ts` answer for the main process.
 */
import { QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vite-plus/test";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { followExportFolderCheckRun } from "../../../src/renderer/platform/export/exportFolderCheck.ts";
import { followExportRun } from "../../../src/renderer/platform/export/exportRun.ts";
import {
  createMockPlatform,
  createExportStandIns,
  createQueryClient,
  getProjectExportDefaultsQuery,
  getExportStatusQuery,
  getHistoryQuery,
  getLastViewedInPreviewPlainDateTimeMsQuery,
  getMontageVideoBytesPerHourQuery,
  getExportFolderCheckOutcomeQuery,
  getExportFolderCheckRunQuery,
  getExportRunQuery,
  getProjectExportOutcomeQuery,
  getProjectExportOverviewQuery,
  getSessionExportOutcomeQuery,
  getSessionExportOverviewQuery,
  EXPORT_FOLDER_CHECK_MUTATION_KEY,
  EXPORT_RUN_MUTATION_KEY,
  setProjectExportDefaultsInCache,
  setLastViewedInPreviewPlainDateTimeMs,
  setExportFolderCheckOutcome,
  setProject,
  setProjectExportOutcome,
  setSessionExportOutcome,
  setSessionView,
  type ExportFolderCheckOutcome,
  type ExportStandInOptions,
  type Platform,
} from "../../../src/renderer/platform/index.ts";
import type { ExportFolderCheckRun, ExportRun, SessionExportOutcome } from "../../../src/shared/api/index.ts";
import { createSessionView } from "../shell/shell-app.tsx";

const EXPORT_RUN: ExportRun = {
  exportRunKind: "session",
  sessionId: "s1",
  isCancelling: false,
  exportProgress: null,
  originalsCheckCounts: null,
  doneFraction: 0.3,
  remainingDurationMs: null,
  projectSessions: null,
};
const CANCELLED: SessionExportOutcome = {
  outcomeKind: "cancelled",
  exportFiles: [],
  targetExportFolder: "/Ausgabe",
  outcomeId: "outcome-1",
  startDefaults: { exportFolder: "/Volumes/Feld/Ausgabe", videoHeight: 720 },
};

describe("the cached answers about the export", () => {
  it("compares the session with its last export again after a change to it", async () => {
    // Given
    const { client, getOutdated } = await createFilledCache();
    // When
    setSessionView(client, "s1", createSessionView("s1"));
    // Then: only what compares; the last answer stays until the new one is there
    expect(getOutdated()).toEqual(["exportStatus", "sessionExportOverview"]);
  });

  it("asks again for everything that depends on the defaults once they change", async () => {
    // Given
    const { client, platform, queries, getOutdated } = await createFilledCache();
    // When: the montage video is switched off
    setProjectExportDefaultsInCache(client, await platform.setProjectExportDefaults({ video: false }));
    // Then: the new defaults are in, without the viewer, and the figures made from them are out of date
    expect(client.getQueryData(queries.projectExportDefaults.queryKey)).toMatchObject({ video: false, viewer: false });
    expect(getOutdated()).toEqual(["bytesPerHour", "exportStatus", "sessionExportOverview", "projectExportOverview"]);
    // And: the next overview no longer chooses either file
    const { plannedExportFiles } = await client.fetchQuery(queries.sessionExportOverview);
    expect(plannedExportFiles.filter(({ isChosen }) => isChosen).map(({ exportFileKind }) => exportFileKind)).toEqual([
      "sessionTranscript",
      "documentVariables",
      "companionLog",
      "readme",
      "changeLog",
      "checksumList",
    ]);
  });

  it("asks for the defaults again after undo, and forgets them with another project", async () => {
    // Given: a project whose defaults are known
    const { client, queries, getOutdated } = await createFilledCache();
    const project = { path: "/a.feldspur", name: "A", sessions: [createFieldSession("s1", "A", "2026-09-14")] };
    client.setQueryData(["project"], project);
    // When: undo answers with the project, then another one is opened
    setProject(client, { ...project });
    expect(getOutdated()).toContain("projectExportDefaults");
    setProject(client, { ...project, path: "/b.feldspur" });
    // Then
    expect(client.getQueryData(queries.projectExportDefaults.queryKey)).toBeUndefined();
  });

  it("remembers the moment looked at last per session", () => {
    const client = createQueryClient();
    setLastViewedInPreviewPlainDateTimeMs(client, "s1", 1_000);
    expect(client.getQueryData(getLastViewedInPreviewPlainDateTimeMsQuery("s1").queryKey)).toBe(1_000);
    expect(client.getQueryData(getLastViewedInPreviewPlainDateTimeMsQuery("s2").queryKey)).toBeUndefined();
  });
});

describe("the running export in the cache", () => {
  it("follows the main process and asks for what the run changed once it is over", async () => {
    // Given: a cache that listens
    let announce: (exportRun: ExportRun | null) => void = () => {};
    const onExportRun: Platform["onExportRun"] = (callback) => {
      announce = callback;
      return () => {};
    };
    const { client, platform, queries, getOutdated } = await createFilledCache(
      {},
      {
        onExportRun,
        getHistoryState: async () => ({ undo: null, redo: null, serial: 0 }),
      },
    );
    const historyQuery = getHistoryQuery(platform);
    await client.fetchQuery(historyQuery);
    followExportRun(platform, client);
    // When: the export starts, perhaps after it asked for the export folder
    announce(EXPORT_RUN);
    // Then: the run is in, and what depends on the export folder is asked for again, with its undo step
    const outdatedAtStart = ["projectExportDefaults", "bytesPerHour", "exportStatus"];
    outdatedAtStart.push("sessionExportOverview", "projectExportOverview");
    // And: how the last export of all sessions ended, which the export of one session makes the main process forget
    outdatedAtStart.push("projectExportOutcome");
    expect(client.getQueryData(queries.exportRun.queryKey)).toEqual(EXPORT_RUN);
    expect(getOutdated()).toEqual(outdatedAtStart);
    expect(client.getQueryState(historyQuery.queryKey)?.isInvalidated).toBe(true);
    // When: it goes on, Then: only the run changes
    await client.fetchQuery(queries.projectExportDefaults);
    announce({ ...EXPORT_RUN, doneFraction: 0.5 });
    expect(client.getQueryData(queries.exportRun.queryKey)).toMatchObject({ doneFraction: 0.5 });
    expect(getOutdated()).toEqual(outdatedAtStart.slice(1));
    // When: it is over
    announce(null);
    // Then
    expect(getOutdated()).toEqual(Object.keys(queries).filter((name) => name !== "exportRun"));
    await vi.waitFor(() => expect(client.getQueryData(queries.exportRun.queryKey)).toBeNull());
  });

  it("keeps the run until what it changed for the sessions is answered, unless another one has started", async () => {
    // Given: a cache that listens, and a room that shows the overview of the session
    let announce: (exportRun: ExportRun | null) => void = () => {};
    let isOverviewHeldBack = false;
    const heldBackOverviewAnswers: (() => void)[] = [];
    const stand = createExportStandIns();
    const { client, platform, queries } = await createFilledCache(
      {},
      {
        onExportRun: (callback) => {
          announce = callback;
          return () => {};
        },
        getHistoryState: async () => ({ undo: null, redo: null, serial: 0 }),
        getSessionExportOverview: async (sessionId) => {
          if (isOverviewHeldBack) await new Promise<void>((resolve) => heldBackOverviewAnswers.push(resolve));
          return stand.getSessionExportOverview(sessionId);
        },
      },
    );
    const historyQuery = getHistoryQuery(platform);
    await client.fetchQuery(historyQuery);
    const stopObserving = new QueryObserver(client, queries.sessionExportOverview).subscribe(() => {});
    followExportRun(platform, client);
    const getRun = () => client.getQueryData(queries.exportRun.queryKey);
    const answerOverviews = () => heldBackOverviewAnswers.splice(0).forEach((answer) => answer());
    announce(EXPORT_RUN);

    // When: the run is over, but the main process has not said yet what lies in the folder now
    isOverviewHeldBack = true;
    announce(null);
    await vi.waitFor(() => expect(heldBackOverviewAnswers).toHaveLength(1));
    // Then: the run still stands as it was said last
    expect(getRun()).toEqual(EXPORT_RUN);
    // When: the answer is there, Then: the run is gone
    answerOverviews();
    await vi.waitFor(() => expect(getRun()).toBeNull());

    // When: a run ends and the next one starts before the answer is there
    isOverviewHeldBack = false;
    announce(EXPORT_RUN);
    await client.fetchQuery(historyQuery);
    isOverviewHeldBack = true;
    announce(null);
    const nextRun = { ...EXPORT_RUN, doneFraction: 0 };
    announce(nextRun);
    await vi.waitFor(() => expect(heldBackOverviewAnswers.length).toBeGreaterThan(0));
    answerOverviews();
    await new Promise((resolve) => setTimeout(resolve, 20));
    answerOverviews();
    await new Promise((resolve) => setTimeout(resolve, 20));
    // Then: the new run stays, and its start asked for the history again
    expect(getRun()).toEqual(nextRun);
    expect(client.getQueryState(historyQuery.queryKey)?.isInvalidated).toBe(true);
    stopObserving();
  });

  it("keeps how the exports ended until it is put in anew", async () => {
    // Given: a run and an ended export the main process still knows, as after a reload of the window
    const { client, platform, queries } = await createFilledCache({
      exportRun: EXPORT_RUN,
      sessionExportOutcome: CANCELLED,
    });
    expect(client.getQueryData(queries.exportRun.queryKey)).toEqual(EXPORT_RUN);
    expect(client.getQueryData(queries.sessionExportOutcome.queryKey)).toEqual({
      ...CANCELLED,
      outcomeId: expect.any(String),
    });
    // When: the note is closed, and all sessions are exported
    setSessionExportOutcome(client, "s1", null);
    setProjectExportOutcome(client, await platform.exportProject({ sessionIds: ["s1"] }));
    // Then
    expect(client.getQueryData(queries.sessionExportOutcome.queryKey)).toBeNull();
    expect(client.getQueryData(queries.projectExportOutcome.queryKey)).toMatchObject({ isComplete: true });
  });

  it("tells a started export and a started folder check apart", () => {
    expect(EXPORT_RUN_MUTATION_KEY).not.toEqual(EXPORT_FOLDER_CHECK_MUTATION_KEY);
  });
});

describe("the check of an export folder in the cache", () => {
  it("follows the main process and keeps how the check ended", async () => {
    // Given: a cache that listens
    const client = createQueryClient();
    let announce: (exportFolderCheckRun: ExportFolderCheckRun | null) => void = () => {};
    const platform = createMockPlatform({
      ...createExportStandIns(),
      onExportFolderCheckRun: (callback) => {
        announce = callback;
        return () => {};
      },
    });
    await client.fetchQuery(getExportFolderCheckRunQuery(platform));
    followExportFolderCheckRun(platform, client);
    // When
    const run: ExportFolderCheckRun = { folder: "/Ausgabe", doneCount: 2, totalCount: 8, isCancelling: false };
    announce(run);
    // Then
    expect(client.getQueryData(getExportFolderCheckRunQuery(platform).queryKey)).toEqual(run);
    // When: it is over and the asking part puts in the answer
    announce(null);
    const folderCheck = await platform.checkExportFolder();
    const exportFolderCheckOutcome: ExportFolderCheckOutcome = { outcomeKind: "checked", folderCheck: folderCheck! };
    setExportFolderCheckOutcome(client, exportFolderCheckOutcome);
    // Then
    expect(client.getQueryData(getExportFolderCheckRunQuery(platform).queryKey)).toBeNull();
    expect(client.getQueryData(getExportFolderCheckOutcomeQuery().queryKey)).toEqual(exportFolderCheckOutcome);
  });
});

/** A cache in which everything about the export of session `s1` was asked for once. */
async function createFilledCache(options: ExportStandInOptions = {}, calls: Partial<Platform> = {}) {
  const client = createQueryClient();
  const platform = createMockPlatform({
    ...createExportStandIns(options),
    getExportStatus: async () => null,
    ...calls,
  });
  const queries = {
    projectExportDefaults: getProjectExportDefaultsQuery(platform),
    bytesPerHour: getMontageVideoBytesPerHourQuery(platform),
    exportStatus: getExportStatusQuery(platform, "s1"),
    sessionExportOverview: getSessionExportOverviewQuery(platform, "s1"),
    projectExportOverview: getProjectExportOverviewQuery(platform),
    exportRun: getExportRunQuery(platform),
    sessionExportOutcome: getSessionExportOutcomeQuery(platform, "s1"),
    projectExportOutcome: getProjectExportOutcomeQuery(platform),
  };
  await client.fetchQuery(queries.projectExportDefaults);
  await client.fetchQuery(queries.bytesPerHour);
  await client.fetchQuery(queries.exportStatus);
  await client.fetchQuery(queries.sessionExportOverview);
  await client.fetchQuery(queries.projectExportOverview);
  await client.fetchQuery(queries.exportRun);
  await client.fetchQuery(queries.sessionExportOutcome);
  await client.fetchQuery(queries.projectExportOutcome);
  /** Names of the answers that count as out of date. */
  const getOutdated = () =>
    Object.entries(queries)
      .filter(([, { queryKey }]) => client.getQueryState(queryKey)?.isInvalidated)
      .map(([name]) => name);
  return { client, platform, queries, getOutdated };
}

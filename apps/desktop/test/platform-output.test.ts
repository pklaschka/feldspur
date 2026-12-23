// @vitest-environment happy-dom
/**
 * What `platform` keeps about the export in the TanStack Query cache (`output.ts`, `exportDefaults.ts`,
 * `outputRun.ts`, `outputFolderCheck.ts`): what is asked for again after a change and after a run, and what stays.
 * The stand-ins of `fakeOutput.ts` answer for the main process.
 */
import { describe, expect, it } from "vite-plus/test";
import { createProjectSession } from "../src/renderer/gallery/fixtures.ts";
import { followOutputFolderCheckRun } from "../src/renderer/platform/outputFolderCheck.ts";
import { followOutputRun } from "../src/renderer/platform/outputRun.ts";
import {
  createFakePlatform,
  createOutputStandIns,
  createQueryClient,
  getExportDefaultsQuery,
  getExportStatusQuery,
  getHistoryQuery,
  getLastViewedPlainDateTimeMsQuery,
  getMontageVideoBytesPerHourQuery,
  getOutputFolderCheckOutcomeQuery,
  getOutputFolderCheckRunQuery,
  getOutputRunQuery,
  getProjectOutputOutcomeQuery,
  getProjectOutputOverviewQuery,
  getSessionOutputOutcomeQuery,
  getSessionOutputOverviewQuery,
  OUTPUT_FOLDER_CHECK_MUTATION_KEY,
  OUTPUT_RUN_MUTATION_KEY,
  setExportDefaultsInCache,
  setLastViewedPlainDateTimeMs,
  setOutputFolderCheckOutcome,
  setProject,
  setProjectOutputOutcome,
  setSessionOutputOutcome,
  setSessionView,
  type OutputFolderCheckOutcome,
  type OutputStandInOptions,
  type Platform,
} from "../src/renderer/platform/index.ts";
import type { OutputFolderCheckRun, OutputRun, SessionOutputOutcome } from "../src/shared/api.ts";
import { createSessionView } from "./shell-app.tsx";

const OUTPUT_RUN: OutputRun = {
  kind: "session",
  sessionId: "s1",
  isCancelling: false,
  exportProgress: null,
  originalsCheckCounts: null,
  doneFraction: 0.3,
  remainingDurationMs: null,
  projectSessions: null,
};
const CANCELLED: SessionOutputOutcome = { kind: "cancelled", exportFiles: [] };

/** A cache in which everything about the export of session `s1` was asked for once. */
async function createFilledCache(options: OutputStandInOptions = {}, calls: Partial<Platform> = {}) {
  const client = createQueryClient();
  const platform = createFakePlatform({
    ...createOutputStandIns(options),
    getExportStatus: async () => null,
    ...calls,
  });
  const queries = {
    exportDefaults: getExportDefaultsQuery(platform),
    bytesPerHour: getMontageVideoBytesPerHourQuery(platform),
    exportStatus: getExportStatusQuery(platform, "s1"),
    sessionOutputOverview: getSessionOutputOverviewQuery(platform, "s1"),
    projectOutputOverview: getProjectOutputOverviewQuery(platform),
    outputRun: getOutputRunQuery(platform),
    sessionOutputOutcome: getSessionOutputOutcomeQuery(platform, "s1"),
    projectOutputOutcome: getProjectOutputOutcomeQuery(platform),
  };
  await client.fetchQuery(queries.exportDefaults);
  await client.fetchQuery(queries.bytesPerHour);
  await client.fetchQuery(queries.exportStatus);
  await client.fetchQuery(queries.sessionOutputOverview);
  await client.fetchQuery(queries.projectOutputOverview);
  await client.fetchQuery(queries.outputRun);
  await client.fetchQuery(queries.sessionOutputOutcome);
  await client.fetchQuery(queries.projectOutputOutcome);
  /** Names of the answers that count as out of date. */
  const getOutdated = () =>
    Object.entries(queries)
      .filter(([, { queryKey }]) => client.getQueryState(queryKey)?.isInvalidated)
      .map(([name]) => name);
  return { client, platform, queries, getOutdated };
}

describe("the cached answers about the export", () => {
  it("compares the session with its last export again after a change to it", async () => {
    // Given
    const { client, getOutdated } = await createFilledCache();
    // When
    setSessionView(client, "s1", createSessionView("s1"));
    // Then: only what compares; the last answer stays until the new one is there
    expect(getOutdated()).toEqual(["exportStatus", "sessionOutputOverview"]);
  });

  it("asks again for everything that depends on the defaults once they change", async () => {
    // Given
    const { client, platform, queries, getOutdated } = await createFilledCache();
    // When: the montage video is switched off
    setExportDefaultsInCache(client, await platform.setExportDefaults({ video: false }));
    // Then: the new defaults are in, without the viewer, and the figures made from them are out of date
    expect(client.getQueryData(queries.exportDefaults.queryKey)).toMatchObject({ video: false, viewer: false });
    expect(getOutdated()).toEqual(["bytesPerHour", "exportStatus", "sessionOutputOverview", "projectOutputOverview"]);
    // And: the next overview no longer chooses either file
    const { plannedExportFiles } = await client.fetchQuery(queries.sessionOutputOverview);
    expect(plannedExportFiles.filter(({ isChosen }) => isChosen).map(({ kind }) => kind)).toEqual([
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
    const project = { path: "/a.feldspur", name: "A", sessions: [createProjectSession("s1", "A", "2026-09-14")] };
    client.setQueryData(["project"], project);
    // When: undo answers with the project, then another one is opened
    setProject(client, { ...project });
    expect(getOutdated()).toContain("exportDefaults");
    setProject(client, { ...project, path: "/b.feldspur" });
    // Then
    expect(client.getQueryData(queries.exportDefaults.queryKey)).toBeUndefined();
  });

  it("remembers the place looked at last per session", () => {
    const client = createQueryClient();
    setLastViewedPlainDateTimeMs(client, "s1", 1_000);
    expect(client.getQueryData(getLastViewedPlainDateTimeMsQuery("s1").queryKey)).toBe(1_000);
    expect(client.getQueryData(getLastViewedPlainDateTimeMsQuery("s2").queryKey)).toBeUndefined();
  });
});

describe("the running export in the cache", () => {
  it("follows the main process and asks for what the run changed once it is over", async () => {
    // Given: a cache that listens
    let announce: (outputRun: OutputRun | null) => void = () => {};
    const onOutputRun: Platform["onOutputRun"] = (callback) => {
      announce = callback;
      return () => {};
    };
    const { client, platform, queries, getOutdated } = await createFilledCache(
      {},
      {
        onOutputRun,
        getHistoryState: async () => ({ undo: null, redo: null, serial: 0 }),
      },
    );
    const historyQuery = getHistoryQuery(platform);
    await client.fetchQuery(historyQuery);
    followOutputRun(platform, client);
    // When: the export starts, perhaps after it asked for the output folder
    announce(OUTPUT_RUN);
    // Then: the run is in, and what depends on the output folder is asked for again, with its undo step
    const outdatedAtStart = ["exportDefaults", "bytesPerHour", "exportStatus"];
    outdatedAtStart.push("sessionOutputOverview", "projectOutputOverview");
    expect(client.getQueryData(queries.outputRun.queryKey)).toEqual(OUTPUT_RUN);
    expect(getOutdated()).toEqual(outdatedAtStart);
    expect(client.getQueryState(historyQuery.queryKey)?.isInvalidated).toBe(true);
    // When: it goes on, Then: only the run changes
    await client.fetchQuery(queries.exportDefaults);
    announce({ ...OUTPUT_RUN, doneFraction: 0.5 });
    expect(client.getQueryData(queries.outputRun.queryKey)).toMatchObject({ doneFraction: 0.5 });
    expect(getOutdated()).toEqual(outdatedAtStart.slice(1));
    // When: it is over
    announce(null);
    // Then
    expect(client.getQueryData(queries.outputRun.queryKey)).toBeNull();
    expect(getOutdated()).toEqual(Object.keys(queries).filter((name) => name !== "outputRun"));
  });

  it("keeps how the exports ended until it is put in anew", async () => {
    // Given: a run and an ended export the main process still knows, as after a reload of the window
    const { client, platform, queries } = await createFilledCache({
      outputRun: OUTPUT_RUN,
      sessionOutputOutcome: CANCELLED,
    });
    expect(client.getQueryData(queries.outputRun.queryKey)).toEqual(OUTPUT_RUN);
    expect(client.getQueryData(queries.sessionOutputOutcome.queryKey)).toEqual(CANCELLED);
    // When: the note is closed, and all sessions are exported
    setSessionOutputOutcome(client, "s1", null);
    setProjectOutputOutcome(client, await platform.exportProject({ sessionIds: ["s1"] }));
    // Then
    expect(client.getQueryData(queries.sessionOutputOutcome.queryKey)).toBeNull();
    expect(client.getQueryData(queries.projectOutputOutcome.queryKey)).toMatchObject({ complete: true });
  });

  it("tells a started export and a started folder check apart", () => {
    expect(OUTPUT_RUN_MUTATION_KEY).not.toEqual(OUTPUT_FOLDER_CHECK_MUTATION_KEY);
  });
});

describe("the check of an output folder in the cache", () => {
  it("follows the main process and keeps how the check ended", async () => {
    // Given: a cache that listens
    const client = createQueryClient();
    let announce: (outputFolderCheckRun: OutputFolderCheckRun | null) => void = () => {};
    const platform = createFakePlatform({
      ...createOutputStandIns(),
      onOutputFolderCheckRun: (callback) => {
        announce = callback;
        return () => {};
      },
    });
    await client.fetchQuery(getOutputFolderCheckRunQuery(platform));
    followOutputFolderCheckRun(platform, client);
    // When
    const run: OutputFolderCheckRun = { dir: "/Ausgabe", doneCount: 2, totalCount: 8, isCancelling: false };
    announce(run);
    // Then
    expect(client.getQueryData(getOutputFolderCheckRunQuery(platform).queryKey)).toEqual(run);
    // When: it is over and the asking part puts in the answer
    announce(null);
    const folderCheck = await platform.checkOutputFolder();
    const outputFolderCheckOutcome: OutputFolderCheckOutcome = { kind: "checked", folderCheck: folderCheck! };
    setOutputFolderCheckOutcome(client, outputFolderCheckOutcome);
    // Then
    expect(client.getQueryData(getOutputFolderCheckRunQuery(platform).queryKey)).toBeNull();
    expect(client.getQueryData(getOutputFolderCheckOutcomeQuery().queryKey)).toEqual(outputFolderCheckOutcome);
  });
});

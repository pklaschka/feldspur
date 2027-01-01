/**
 * Which files of the last export stay in the folder (`packages/media/src/export/last-export/export-keep.ts`) and what the room “Ausgabe”
 * announces about it (`export-plan.ts`): one row per influence on montage video, document variables and companion log.
 * An outdated file that stays would falsify the research, so every influence is checked here.
 */
import { appendFileSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ExportSettings } from "@feldspur/core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import {
  BASE_NAME,
  branchExportDay,
  copyFolder,
  createExportDay,
  DAY_SETTINGS,
  exportDay,
  findSource,
  getNextActions,
  removeExportDay,
  type ExportDay,
} from "./export-day.ts";
import { hasFFmpeg } from "../fixtures.ts";

const VIDEO_NAME = `${BASE_NAME}.mp4`;
const VARIABLES_NAME = `${BASE_NAME}_Variablen.xlsx`;
const COMPANION_LOG_NAME = `${BASE_NAME}_Begleitprotokoll.csv`;

describe.skipIf(!hasFFmpeg())("Files that stay in the folder", () => {
  /** The day as it was exported, video included; every test works on a branch of it. */
  let exportedDay: ExportDay;
  let day: ExportDay;
  let branchNumber = 0;

  beforeAll(async () => {
    exportedDay = await createExportDay();
    await exportDay(exportedDay);
  }, 120_000);
  afterAll(() => removeExportDay(exportedDay));

  // Given: the project right after its export
  beforeEach(() => {
    day = branchExportDay(exportedDay, `Zweig${++branchNumber}`);
  });
  afterEach(() => day.store.close());

  const updateDevice = (fileName: string, patch: Parameters<ExportDay["store"]["updateDevice"]>[1]) =>
    day.store.updateDevice(findSource(day, fileName).deviceId!, patch);
  const updateSource = (fileName: string, patch: Parameters<ExportDay["store"]["updateSource"]>[1]) =>
    day.store.updateSource(findSource(day, fileName).id, patch);

  it("announces that all three stay if nothing changed", () => {
    expect(getNextActions(day)).toMatchObject({
      sessionTranscript: "write",
      montageVideo: "keep",
      documentVariables: "keep",
      companionLog: "keep",
    });
  });

  it.each<{ change: string; apply: () => unknown; video: string; companionLog: string; variables?: string }>([
    {
      change: "another clock correction of the camera",
      apply: () => updateDevice("C0001.MP4", { clockOffsetMs: 1000, offsetBasis: "manual" }),
      video: "write",
      companionLog: "write",
    },
    {
      change: "a time typed by hand",
      apply: () =>
        day.store.addEvidence({
          sourceId: findSource(day, "C0001.MP4").id,
          evidenceKind: "manual",
          clock: "reference",
          plainDateTimeMs: Date.UTC(2026, 8, 14, 10, 15, 3),
          uncertaintyMs: 500,
          detail: "Von Hand",
        }),
      video: "write",
      companionLog: "write",
    },
    {
      change: "an anchor between two recordings",
      apply: () =>
        day.store.addAnchor({
          sessionId: day.sessionId,
          kind: "manual",
          a: { sourceId: findSource(day, "ZOOM0001.m4a").id, atMediaMs: 3000 },
          b: { sourceId: findSource(day, "C0001.MP4").id, atMediaMs: 1000 },
        }),
      video: "write",
      companionLog: "write",
    },
    {
      change: "another volume",
      apply: () => updateSource("ZOOM0001.m4a", { volumeMode: "manual", volumeManualGainDb: -7 }),
      video: "write",
      companionLog: "write",
      // The variables say nothing about the sound.
      variables: "keep",
    },
    {
      change: "the compressor switched off",
      apply: () => updateSource("ZOOM0001.m4a", { isVolumeCompressed: false }),
      video: "write",
      companionLog: "write",
      variables: "keep",
    },
    {
      change: "another title, which stands in the picture and in all names",
      apply: () => day.store.updateSession(day.sessionId, { title: "Hafen" }),
      video: "write",
      companionLog: "write",
    },
    {
      change: "another place, which only stands in the document",
      apply: () => day.store.updateSession(day.sessionId, { place: "Marktplatz" }),
      video: "keep",
      companionLog: "keep",
    },
    {
      change: "another device name",
      apply: () => updateDevice("ZOOM0001.m4a", { label: "Ansteckmikrofon" }),
      video: "write",
      companionLog: "write",
    },
    {
      change: "episodes named in real time, which become chapters",
      apply: () => day.store.updateSession(day.sessionId, { episodes: true }),
      video: "write",
      companionLog: "keep",
    },
    {
      change: "a recording taken off the timeline",
      apply: () => updateSource("C0001.MP4", { role: "context" }),
      video: "write",
      companionLog: "write",
    },
    {
      change: "a transcription line",
      apply: () =>
        day.store.addTranscriptLine({
          sourceId: findSource(day, "ZOOM0001.m4a").id,
          atMediaMs: 1000,
          speaker: "B1",
          text: "Neu",
        }),
      video: "keep",
      companionLog: "keep",
    },
    {
      change: "another text of the diary entry",
      apply: () =>
        day.store.updateDiaryEntry(day.store.listDiaryEntries(day.sessionId)[0]!.id, { shortText: "Anders" }),
      video: "keep",
      companionLog: "keep",
    },
    {
      change: "a description of the photo",
      apply: () => updateSource("IMG_20260914_101503.jpg", { imageDescription: "Ein Stand" }),
      video: "keep",
      companionLog: "keep",
    },
  ])(
    "after $change: video $video, companion log $companionLog",
    ({ apply, video, companionLog, variables = "write" }) => {
      // When: that changes
      apply();
      // Then: the affected files are written anew. The variables carry the montage ID, which changes with every text.
      expect(getNextActions(day)).toMatchObject({ montageVideo: video, companionLog, documentVariables: variables });
    },
  );

  it.each<{ setting: string; settings: Partial<ExportSettings>; video: string; variables: string }>([
    { setting: "frame height", settings: { videoHeight: 720 }, video: "write", variables: "keep" },
    { setting: "frame rate", settings: { videoFps: 25 }, video: "write", variables: "keep" },
    { setting: "quality", settings: { videoQuality: "high" }, video: "write", variables: "keep" },
    { setting: "main source only", settings: { mixAudio: false }, video: "write", variables: "keep" },
    { setting: "no device tracks", settings: { deviceTracks: false }, video: "write", variables: "keep" },
    { setting: "no video", settings: { video: false }, video: "remove", variables: "keep" },
    { setting: "with viewer", settings: { viewer: true }, video: "keep", variables: "keep" },
  ])("with other settings ($setting): video $video, variables $variables", ({ settings, video, variables }) => {
    expect(getNextActions(day, { ...DAY_SETTINGS, ...settings })).toMatchObject({
      montageVideo: video,
      documentVariables: variables,
    });
  });

  it("writes video and variables anew for the montage by episodes", { timeout: 60_000 }, async () => {
    // Given: a session that forms episodes, exported in real time
    day.outFolder = join(day.folder, "episoden");
    day.store.updateSession(day.sessionId, { episodes: true });
    await exportDay(day);
    expect(getNextActions(day)).toMatchObject({ montageVideo: "keep", documentVariables: "keep" });
    // When: the next export is to be cut by episodes
    const nextActions = getNextActions(day, { ...DAY_SETTINGS, realtime: false });
    // Then: cards stand between the episodes, and the variables carry another montage ID
    expect(nextActions).toMatchObject({ montageVideo: "write", documentVariables: "write" });
  });

  it.each<{ incident: string; happen: (outFolder: string) => unknown }>([
    { incident: "is gone", happen: (outFolder) => rmSync(join(outFolder, VIDEO_NAME)) },
    { incident: "was changed", happen: (outFolder) => appendFileSync(join(outFolder, VIDEO_NAME), "x") },
    {
      incident: "has another date",
      happen: (outFolder) => utimesSync(join(outFolder, VIDEO_NAME), 1_000_000, 1_000_000),
    },
  ])("writes the video anew if it $incident", ({ happen }) => {
    // Given: the export lies in a folder of its own, with the stamps of its files there
    day.outFolder = join(day.folder, `Ordner${branchNumber}`);
    copyFolder(exportedDay.outFolder, day.outFolder);
    const record = day.store.getExportRecord(day.sessionId)!;
    for (const [fileName, stamp] of Object.entries(record.fileStamps)) {
      const modifiedAt = Number(stamp.split(":")[1]) / 1000;
      utimesSync(join(day.outFolder, fileName), modifiedAt, modifiedAt);
    }
    day.store.saveExportRecord({ ...record, folder: day.outFolder });
    expect(getNextActions(day).montageVideo).toBe("keep");
    // When: something happens to the video outside the app
    happen(day.outFolder);
    // Then: only the video is written anew
    expect(getNextActions(day)).toMatchObject({ montageVideo: "write", companionLog: "keep" });
  });

  it("writes everything anew after an export of an older version, into another folder, or without any", () => {
    const record = day.store.getExportRecord(day.sessionId)!;
    const allWritten = { montageVideo: "write", documentVariables: "write", companionLog: "write" };
    // Then: without stamps (before v0.6.0) nothing can be proven
    day.store.saveExportRecord({ ...record, fileStamps: {} });
    expect(getNextActions(day)).toMatchObject(allWritten);
    // Then: without keys neither
    const noKeys = { montageVideo: null, documentVariables: null, companionLog: null };
    day.store.saveExportRecord({ ...record, reusableFileKeys: noKeys });
    expect(getNextActions(day)).toMatchObject(allWritten);
    // Then: another folder, and no export at all
    day.store.saveExportRecord(record);
    expect(getNextActions({ ...day, outFolder: join(day.folder, "woanders") })).toMatchObject(allWritten);
    day.store.deleteExportRecord(day.sessionId);
    expect(getNextActions(day)).toMatchObject(allWritten);
  });

  it("writes the video anew if the file of a recording changed since", () => {
    // Given: the original has another modification time than when the video was made
    const path = findSource(day, "C0001.MP4").originalPath;
    const { atime, mtime } = statSync(path);
    utimesSync(path, atime, new Date(mtime.getTime() + 5000));
    try {
      // Then: the video may show something else than the file does now
      expect(getNextActions(day)).toMatchObject({ montageVideo: "write", companionLog: "keep" });
    } finally {
      utimesSync(path, atime, mtime);
    }
  });

  it("really leaves the video when only text changed, and writes the viewer to it", { timeout: 60_000 }, async () => {
    // Given: a new transcription line
    const videoBefore = statSync(join(day.outFolder, VIDEO_NAME));
    const variablesBefore = readFileSync(join(day.outFolder, VARIABLES_NAME));
    const transcriptBefore = readFileSync(join(day.outFolder, `${BASE_NAME}.docx`));
    day.store.addTranscriptLine({
      sourceId: findSource(day, "ZOOM0001.m4a").id,
      atMediaMs: 1000,
      speaker: "B1",
      text: "Neu",
    });
    const states: Record<string, string> = {};
    // When: exported again, now with viewer and checksum list
    const result = await exportDay(
      day,
      { ...DAY_SETTINGS, viewer: true, manifest: true },
      { onFiles: (list) => list.forEach((file) => (states[file.exportFileKind] = file.state)) },
    );
    // Then: video and companion log are the same files as before, the rest is new
    expect(states).toEqual({
      sessionTranscript: "done",
      documentVariables: "done",
      companionLog: "kept",
      montageVideo: "kept",
      viewer: "done",
      checksumList: "done",
    });
    expect(statSync(join(day.outFolder, VIDEO_NAME))).toMatchObject({
      mtimeMs: videoBefore.mtimeMs,
      ino: videoBefore.ino,
    });
    expect(readFileSync(join(day.outFolder, VARIABLES_NAME))).not.toEqual(variablesBefore);
    expect(readFileSync(join(day.outFolder, `${BASE_NAME}.docx`))).not.toEqual(transcriptBefore);
    // Then: the export counts all files as its own, the checksum list vouches for the ones that stayed too
    expect(result.files).toEqual(expect.arrayContaining([VIDEO_NAME, COMPANION_LOG_NAME]));
    expect(result.montageRenderDurationMs).toBeNull();
    expect(readFileSync(join(day.outFolder, "manifest-sha256.txt"), "utf8")).toContain(VIDEO_NAME);
    // Then: the viewer offers the audio tracks the video has
    expect(readFileSync(join(day.outFolder, `${BASE_NAME}.html`), "utf8")).toContain("Mischung aller Geräte");
  });

  it("writes every file if asked to, and one whose time is a little off in any case", { timeout: 60_000 }, async () => {
    // Given: a folder of its own with a finished export
    day.outFolder = join(day.folder, "alles-neu");
    await exportDay(day);
    const readInode = (fileName: string) => statSync(join(day.outFolder, fileName)).ino;
    const inodesBefore = [VIDEO_NAME, COMPANION_LOG_NAME].map(readInode);
    // When: exported again with “alles neu schreiben”
    await exportDay(day, DAY_SETTINGS, { rewriteAll: true });
    // Then: both are new files although nothing changed
    const inodesAfter = [VIDEO_NAME, COMPANION_LOG_NAME].map(readInode);
    expect(inodesAfter[0]).not.toBe(inodesBefore[0]);
    expect(inodesAfter[1]).not.toBe(inodesBefore[1]);
    // When: the time of the companion log is a little off (a drive that keeps it coarser) and it is exported without
    // that wish
    const logPath = join(day.outFolder, COMPANION_LOG_NAME);
    const { atime, mtimeMs } = statSync(logPath);
    utimesSync(logPath, atime, new Date(mtimeMs + 1000));
    await exportDay(day);
    // Then: the log is written anew, because nothing proves it is the same; the video stays
    expect(readInode(COMPANION_LOG_NAME)).not.toBe(inodesAfter[1]);
    expect(readInode(VIDEO_NAME)).toBe(inodesAfter[0]);
  });

  it("writes the companion log anew when an original was changed, and says so", { timeout: 60_000 }, async () => {
    // Given: an export after a check that found every original unchanged
    day.outFolder = join(day.folder, "originale-geprueft");
    const photo = findSource(day, "IMG_20260914_101503.jpg");
    const getStates = (state: "ok" | "missing") => ({
      originalStates: new Map(
        day.store
          .listSources(day.sessionId)
          .map((source) => [source.id, source.id === photo.id ? state : ("ok" as const)]),
      ),
    });
    await exportDay(day, DAY_SETTINGS, getStates("ok"));
    const readInode = (fileName: string) => statSync(join(day.outFolder, fileName)).ino;
    const inodesBefore = [VIDEO_NAME, COMPANION_LOG_NAME].map(readInode);
    // When: exported again after the same finding, then after one that misses the photo
    await exportDay(day, DAY_SETTINGS, getStates("ok"));
    expect([VIDEO_NAME, COMPANION_LOG_NAME].map(readInode)).toEqual(inodesBefore);
    await exportDay(day, DAY_SETTINGS, getStates("missing"));
    // Then: the log names it, the montage video stays
    expect(readInode(VIDEO_NAME)).toBe(inodesBefore[0]);
    const photoRow = readFileSync(join(day.outFolder, COMPANION_LOG_NAME), "utf8")
      .split("\r\n")
      .find((row) => row.startsWith(`${photo.label};`));
    expect(photoRow).toContain(`;${photo.sha256};fehlt;`);
  });

  it("does not trust a stamp for a file that is saved while the stills are made", { timeout: 60_000 }, async () => {
    // Given: a finished export in a folder of its own
    day.outFolder = join(day.folder, "waehrenddessen");
    await exportDay(day);
    // When: during the next one, before anything is written, someone saves the companion log
    let isTouched = false;
    const nextExport = exportDay(day, DAY_SETTINGS, {
      onProgress: (step) => {
        if (step !== "stills" || isTouched) return;
        isTouched = true;
        writeFileSync(join(day.outFolder, COMPANION_LOG_NAME), "von Hand");
      },
    });
    // Then: it is not kept as Feldspur's file, and not replaced either: the export stops at it
    await expect(nextExport).rejects.toMatchObject({
      code: "media/export.changedFileInFolder",
      params: { fileName: COMPANION_LOG_NAME },
    });
    expect(isTouched).toBe(true);
    expect(readFileSync(join(day.outFolder, COMPANION_LOG_NAME), "utf8")).toBe("von Hand");
  });
});

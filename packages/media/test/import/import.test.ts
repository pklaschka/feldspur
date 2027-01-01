/**
 * Collect step (`packages/media/src/import/import.ts`): import plan of a generated field day and taking it over into the
 * project; plus progress, cancellation and second attempt for large folders.
 */
import { toPlainDateTimeMs, type PlainDateTimeMs } from "@feldspur/core/time";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { getEffectivePlainDateTimeMs, toPlainTimeString, ProjectStore, resolveTimeline } from "@feldspur/core";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import {
  applyImport,
  ScanCache,
  scanPaths,
  tallyCandidates,
  type ImportCandidate,
  type ScanProgress,
} from "../../src/import/import.ts";
import { hasFFmpeg, hasX265, makeAudio, makeFieldDay, makeVideo } from "../fixtures.ts";

describe.skipIf(!hasFFmpeg())("Collecting a field day", () => {
  let folder: string;
  let plan: ImportCandidate[];
  const findByName = (fileName: string) => plan.find((candidate) => candidate.fileName === fileName)!;

  // Given: an invented field day with recorder, two camera clips, two phones and a diary page
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-import-"));
    makeFieldDay(folder);
    plan = await scanPaths([folder]);
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("finds all sources, skips sidecar files", () => {
    expect(plan.map((candidate) => candidate.fileName).sort()).toEqual([
      "C0012.MP4",
      "C0013.MP4",
      "IMG_0231.jpg",
      "IMG_20260914_104050.jpg",
      "Tagebuch_S01.jpg",
      "ZOOM0004.m4a",
    ]);
  });

  it.each`
    file                  | sourceKind
    ${"C0012.MP4"}        | ${"video"}
    ${"ZOOM0004.m4a"}     | ${"audio"}
    ${"Tagebuch_S01.jpg"} | ${"diary"}
    ${"IMG_0231.jpg"}     | ${"photo"}
  `("$file is collected as $sourceKind", ({ file, sourceKind }) => {
    expect(findByName(file).sourceKind).toBe(sourceKind);
  });

  it("reads length and checksum", () => {
    expect(findByName("C0012.MP4").durationMs).toBeGreaterThanOrEqual(1900);
    expect(findByName("IMG_0231.jpg").sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("reads time evidence from metadata, EXIF and file names", () => {
    expect(
      findByName("C0012.MP4").evidence.map((evidence) => [
        evidence.evidenceKind,
        toPlainTimeString(evidence.plainDateTimeMs),
      ]),
    ).toEqual([
      ["metadata", "08:18:47"], // as written; conversion happens when placing
    ]);
    expect(new Date(findByName("C0012.MP4").evidence[0]!.epochMs!).toISOString()).toBe("2026-09-14T08:18:47.000Z");
    expect(
      findByName("IMG_0231.jpg").evidence.map((evidence) => [
        evidence.detail,
        toPlainTimeString(evidence.plainDateTimeMs),
      ]),
    ).toEqual([["EXIF", "10:12:34"]]);
    expect(findByName("IMG_20260914_104050.jpg").evidence.map((evidence) => evidence.evidenceKind)).toEqual([
      "filename",
    ]);
    expect(findByName("Tagebuch_S01.jpg").evidence).toEqual([]);
  });

  it("groups by device: model from EXIF, otherwise file name family", () => {
    expect(findByName("C0012.MP4").deviceKey).toBe(findByName("C0013.MP4").deviceKey);
    expect(findByName("IMG_0231.jpg").deviceLabel).toBe("Beispiel Handy Testperson A");
    expect(findByName("IMG_0231.jpg").deviceKey).not.toBe(findByName("IMG_20260914_104050.jpg").deviceKey);
  });

  it("takes the plan over into the project and places correctly by anchor", () => {
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Testmarkt", date: "2026-09-14" });
    // When: the plan is taken over into the project, then six sources on five devices with short labels
    const result = applyImport(store, session.id, plan);
    expect(result.sources).toHaveLength(6);
    expect(result.devicesCreated).toHaveLength(5);
    expect(result.sources.map((source) => source.label).sort()).toEqual([
      "A-01",
      "F-001",
      "F-002",
      "T-01",
      "V-01",
      "V-02",
    ]);

    // When: the recorder is the reference and the sharp sound is set as anchor, then both camera clips are placed
    // correctly
    const findSource = (fileName: string) => result.sources.find((source) => source.fileName === fileName)!;
    store.setReferenceDevice(findSource("ZOOM0004.m4a").deviceId!);
    store.addAnchor({
      sessionId: session.id,
      kind: "sharp-sound",
      a: { sourceId: findSource("ZOOM0004.m4a").id, atMediaMs: 80_000 },
      b: { sourceId: findSource("C0012.MP4").id, atMediaMs: 20_000 },
    });
    const timeline = resolveTimeline(store.loadResolveInput(session.id));
    expect(toPlainTimeString(timeline.placements.get(findSource("C0012.MP4").id)!.startPlainDateTimeMs)).toBe(
      "10:16:00",
    );
    expect(toPlainTimeString(timeline.placements.get(findSource("C0013.MP4").id)!.startPlainDateTimeMs)).toBe(
      "10:40:10",
    );

    // When: the same files are collected once more, then nothing is created twice
    const again = applyImport(store, session.id, plan);
    expect(again.sources).toHaveLength(0);
    expect(again.duplicates).toHaveLength(6);
    store.close();
  });

  it("reads the BWF recording time from recorders' WAV files", async () => {
    // Given: a WAV file with BWF recording start 11:02:03
    const wav = join(folder, "ZOOM0005.WAV");
    makeAudio(wav, { seconds: 1, bwf: { date: "2026-09-14", time: "11:02:03" } });
    const [candidate] = await scanPaths([wav]);
    // Then: it is read as time evidence
    expect(
      candidate!.evidence.map((evidence) => [evidence.detail, toPlainTimeString(evidence.plainDateTimeMs)]),
    ).toEqual([["Metadaten (BWF Aufnahmebeginn)", "11:02:03"]]);
  });

  it("names what it could not find out about a file as a kind, not as a sentence", async () => {
    // Given: a photo whose name and metadata carry no time
    const untimedFolder = join(folder, "untimed");
    mkdirSync(untimedFolder);
    writeFileSync(join(untimedFolder, "Skizze.jpg"), "no image data");
    // When: it is read
    const [candidate] = await scanPaths([untimedFolder]);
    // Then: the finding is a key the UI has a sentence for
    expect(candidate!.warnings).toEqual(["noTime"]);
  });

  it("takes the year of a name without one from the metadata of the file", async () => {
    // Given: a recording named after day and time, without a year
    const recording = join(folder, "21. Sept. um 11-42.m4a");
    makeAudio(recording, { seconds: 1, creationTime: "2026-09-21T09:42:15.000000Z" });
    // When: it is read
    const [candidate] = await scanPaths([recording]);
    // Then: the name is time evidence that says where the year is from
    expect(candidate!.evidence.find(({ evidenceKind }) => evidenceKind === "filename")).toMatchObject({
      plainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-21T11:42:30")),
      uncertaintyMs: 30_000,
      detail: "Dateiname „21. Sept. um 11-42“ (Jahr aus den Metadaten)",
    });
  });

  it("puts a copied file on the device of the others", async () => {
    // Given: two recordings of one camera, the second one renamed by the system when it was copied
    const copyFolder = join(folder, "copies");
    mkdirSync(copyFolder);
    makeVideo(join(copyFolder, "C0021.MP4"), { seconds: 1, creationTime: "2026-09-14T08:00:00.000000Z" });
    makeVideo(join(copyFolder, "C0022 2.MP4"), { seconds: 1, creationTime: "2026-09-14T09:00:00.000000Z" });
    const candidates = await scanPaths([copyFolder]);
    // When: they are collected
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Beispiel", date: "2026-09-14" });
    // Then
    expect(applyImport(store, session.id, candidates).devicesCreated).toHaveLength(1);
    store.close();
  });

  it("reads creation_time with “Z” as UTC and converts to local time", async () => {
    // Given: a video with creation_time 11:29:15 Z
    const utcFolder = join(folder, "utc");
    mkdirSync(utcFolder);
    makeVideo(join(utcFolder, "MVI_0001.MP4"), { seconds: 1, creationTime: "2026-09-07T11:29:15.000000Z" });
    const cands = await scanPaths([utcFolder]);
    // When: it is collected
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Beispiel", date: "2026-09-07" });
    const result = applyImport(store, session.id, cands);
    // Then: the device is treated as UTC, and the video is at 13:29:15 Berlin time
    expect(result.devicesCreated[0]!.timestampsAreUTC).toBe(true);
    const timeline = resolveTimeline(store.loadResolveInput(session.id));
    expect(toPlainTimeString(timeline.placements.get(result.sources[0]!.id)!.startPlainDateTimeMs)).toBe("13:29:15");
    store.close();
  });

  it("recognizes devices that write local time with “Z” by the file name", async () => {
    // Given: two videos whose file name carries the same time of day as creation_time with “Z”
    const plainDateTimeNamesFolder = join(folder, "ortszeit");
    mkdirSync(plainDateTimeNamesFolder);
    makeVideo(join(plainDateTimeNamesFolder, "VID_20260907_140003.mp4"), {
      seconds: 1,
      creationTime: "2026-09-07T14:00:00.000000Z",
    });
    makeVideo(join(plainDateTimeNamesFolder, "VID_20260907_141502.mp4"), {
      seconds: 1,
      creationTime: "2026-09-07T14:15:00.000000Z",
    });
    const candidates = await scanPaths([plainDateTimeNamesFolder]);
    // When: they are collected
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Beispiel", date: "2026-09-07" });
    const result = applyImport(store, session.id, candidates);
    // Then: the device counts as local time, and 14:00 stays 14:00
    expect(result.devicesCreated).toHaveLength(1);
    expect(result.devicesCreated[0]!.timestampsAreUTC).toBe(false);
    const input = store.loadResolveInput(session.id);
    const first = result.sources.find((source) => source.fileName.endsWith("140003.mp4"))!;
    const meta = input.evidence.find(
      (evidence) => evidence.sourceId === first.id && evidence.evidenceKind === "metadata",
    )!;
    expect(toPlainTimeString(getEffectivePlainDateTimeMs(meta, input.devices[0], input.session.timeZone))).toBe(
      "14:00:00",
    );
    store.close();
  });
});

describe("Large folder: progress, cancellation, second attempt", () => {
  let folder: string;
  const FILES = 6;

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-folder-"));
    // Notes need no ffmpeg; 256 KB each, so there is something to read.
    for (let index = 1; index <= FILES; index++)
      writeFileSync(join(folder, `Notiz_${index}.txt`), Buffer.alloc(256 * 1024, index));
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("reports count, current file and bytes read up to the end", async () => {
    // When: the folder with six notes is read
    const seen: ScanProgress[] = [];
    await scanPaths([folder], { onProgress: (progress) => seen.push(progress) });
    // Then: the progress names the file, and at the end count and bytes are right
    const readingProgress = seen.filter((progress) => progress.phase === "reading");
    expect(readingProgress.length).toBeGreaterThan(0);
    expect(readingProgress.some((progress) => progress.path.endsWith("Notiz_1.txt"))).toBe(true);
    expect(readingProgress.at(-1)).toMatchObject({
      done: FILES,
      total: FILES,
      bytesDone: FILES * 256 * 1024,
      path: "",
    });
    expect(readingProgress.at(-1)!.bytesTotal).toBe(FILES * 256 * 1024);
    // And: it counts what was found (issue #197); notes carry no time and no device of their own
    expect(readingProgress.at(-1)!.found).toEqual({
      fileCountBySourceKind: { note: FILES },
      devices: 0,
      startPlainDateTimeMs: null,
      endPlainDateTimeMs: null,
      durationMs: 0,
    });
  });

  it("a cancellation ends the scan, writes nothing, and a new attempt takes over what was read", async () => {
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Beispiel", date: "2026-09-07" });
    const cache = new ScanCache();
    const controller = new AbortController();
    // When: cancelled after two files have been read
    const cancelledScan = scanPaths([folder], {
      cache,
      abortSignal: controller.signal,
      onProgress: (progress) => progress.phase === "reading" && progress.done >= 2 && controller.abort(),
    });
    // Then: the scan ends with cancellation, nothing in the project, what was read is in the cache
    await expect(cancelledScan).rejects.toMatchObject({ name: "AbortError" });
    expect(store.listSources(session.id)).toEqual([]);
    expect(cache.size).toBeGreaterThanOrEqual(2);
    expect(cache.size).toBeLessThan(FILES);

    // When: read once more, then what was read is taken over and the result is the same as without cancellation
    let last: ScanProgress | undefined;
    const again = await scanPaths([folder], { cache, onProgress: (progress) => (last = progress) });
    expect(again).toHaveLength(FILES);
    expect(last!.reused).toBeGreaterThanOrEqual(2);
    expect(again).toEqual(await scanPaths([folder]));
    store.close();
  });

  it("a changed file is read anew on the second attempt", async () => {
    const cache = new ScanCache();
    // Given: a note has already been read once
    const first = await scanPaths([join(folder, "Notiz_1.txt")], { cache });
    // When: it changes and is read once more
    writeFileSync(join(folder, "Notiz_1.txt"), "anders");
    const second = await scanPaths([join(folder, "Notiz_1.txt")], { cache });
    // Then: it has a new checksum (restore afterwards)
    expect(second[0]!.sha256).not.toBe(first[0]!.sha256);
    writeFileSync(join(folder, "Notiz_1.txt"), Buffer.alloc(256 * 1024, 1));
  });

  it("skips what is unreadable with a note instead of cancelling everything", async () => {
    // Given: a folder with one good file and a dead link
    const brokenFolder = join(folder, "with-broken");
    mkdirSync(brokenFolder);
    writeFileSync(join(brokenFolder, "gut.txt"), "ok");
    symlinkSync(join(brokenFolder, "does-not-exist.mp4"), join(brokenFolder, "kaputt.mp4"));
    // When: it is read
    const skipped: unknown[] = [];
    const found = await scanPaths([brokenFolder], {
      onSkipped: (path, error) => skipped.push({ file: basename(path), error }),
    });
    // Then: the good file arrives, and the link is skipped with an error including the system's cause
    expect(found.map((candidate) => candidate.fileName)).toEqual(["gut.txt"]);
    expect(skipped).toEqual([
      {
        file: "kaputt.mp4",
        error: expect.objectContaining({
          code: "media/import.fileUnreadable",
          params: { fileName: "kaputt.mp4" },
          causeChain: expect.objectContaining({ code: "ENOENT" }),
        }),
      },
    ]);
    rmSync(brokenFolder, { recursive: true, force: true });
  });

  it("takes over a photo in a format the app cannot show, with a note", async () => {
    // Given: a HEIC photo
    const formatsFolder = join(folder, "formats");
    mkdirSync(formatsFolder);
    writeFileSync(join(formatsFolder, "IMG_0418.HEIC"), "heic");
    // When: it is read
    const skipped: unknown[] = [];
    const found = await scanPaths([formatsFolder], { onSkipped: (_path, error) => skipped.push(error) });
    // Then: it is taken over, with the note that the window cannot show it
    expect(skipped).toEqual([]);
    expect(found).toEqual([
      expect.objectContaining({
        fileName: "IMG_0418.HEIC",
        sourceKind: "photo",
        warnings: expect.arrayContaining(["notShownInApp"]),
      }),
    ]);
    rmSync(formatsFolder, { recursive: true, force: true });
  });
});

describe.skipIf(!hasFFmpeg())("Files Feldspur reads but does not take", () => {
  let folder: string;
  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-import-skip-"));
  });
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it("skips a video that ffprobe cannot read as damaged", async () => {
    writeFileSync(join(folder, "DSC_0090.MOV"), Buffer.alloc(4096, 7));
    const skipped: unknown[] = [];
    const found = await scanPaths([folder], { onSkipped: (_path, error) => skipped.push(error) });
    expect(found).toEqual([]);
    expect(skipped).toEqual([
      expect.objectContaining({ code: "media/import.fileDamaged", params: { fileName: "DSC_0090.MOV" } }),
    ]);
    rmSync(join(folder, "DSC_0090.MOV"));
  });

  it.skipIf(!hasX265())("takes over an HEVC video without a note: macOS and Windows play it", async () => {
    const path = join(folder, "PXL_20260914_101500.mp4");
    makeVideo(path, { seconds: 1, codec: "hevc" });
    const skipped: unknown[] = [];
    const found = await scanPaths([path], { onSkipped: (_path, error) => skipped.push(error) });
    expect(skipped).toEqual([]);
    expect(found).toEqual([expect.objectContaining({ sourceKind: "video", warnings: [] })]);
  });

  it("takes over a video whose codec the app cannot play, with a note", async () => {
    const path = join(folder, "C0001.mov");
    makeVideo(path, { seconds: 1, codec: "mpeg4" });
    const skipped: unknown[] = [];
    const found = await scanPaths([path], { onSkipped: (_path, error) => skipped.push(error) });
    expect(skipped).toEqual([]);
    expect(found).toEqual([
      expect.objectContaining({ sourceKind: "video", warnings: expect.arrayContaining(["notShownInApp"]) }),
    ]);
  });
});

describe("Summary when collecting (issue #197)", () => {
  const createCandidate = (patch: Partial<ImportCandidate>): ImportCandidate => ({
    path: "/x",
    fileName: "x",
    sizeBytes: 1,
    sha256: "",
    sourceKind: "video",
    durationMs: null,
    metadata: {},
    deviceKey: "k",
    deviceLabel: "K",
    evidence: [],
    warnings: [],
    pdfPageCount: null,
    ...patch,
  });
  const createEvidence = (plainDateTimeMs: PlainDateTimeMs, epochMs: number | null = null) => ({
    evidenceKind: "metadata" as const,
    clock: "device" as const,
    atMediaMs: 0,
    plainDateTimeMs,
    epochMs,
    uncertaintyMs: 1000,
    detail: "",
    raw: "",
  });
  const getPlainDateTimeMsAt = (plainTimeString: string) =>
    toPlainDateTimeMs(Temporal.PlainDate.from("2026-09-14").toPlainDateTime(plainTimeString));

  it("counts kinds and devices (without diary) and takes the span by device time including length", () => {
    const found = tallyCandidates([
      createCandidate({
        sourceKind: "video",
        deviceKey: "a",
        durationMs: 60 * 60_000,
        evidence: [createEvidence(getPlainDateTimeMsAt("09:57"))],
      }),
      createCandidate({
        sourceKind: "audio",
        deviceKey: "b",
        durationMs: 30 * 60_000,
        evidence: [createEvidence(getPlainDateTimeMsAt("12:00"))],
      }),
      createCandidate({
        sourceKind: "photo",
        deviceKey: "a",
        evidence: [createEvidence(getPlainDateTimeMsAt("13:42"))],
      }),
      createCandidate({ sourceKind: "diary", deviceKey: "diary" }),
    ]);
    expect(found).toEqual({
      fileCountBySourceKind: { video: 1, audio: 1, photo: 1, diary: 1 },
      devices: 2,
      startPlainDateTimeMs: getPlainDateTimeMsAt("09:57"),
      endPlainDateTimeMs: getPlainDateTimeMsAt("13:42"),
      durationMs: 90 * 60_000,
    });
  });

  it("converts times marked as UTC into the session's time zone", () => {
    const found = tallyCandidates(
      [createCandidate({ evidence: [createEvidence(getPlainDateTimeMsAt("08:00"), getPlainDateTimeMsAt("08:00"))] })],
      "Europe/Berlin",
    );
    expect(found.startPlainDateTimeMs).toBe(getPlainDateTimeMsAt("10:00"));
  });
});

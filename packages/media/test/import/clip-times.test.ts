/**
 * Sharpen time evidence per device (`packages/media/src/import/clip-times.ts`): creation_time as start or end,
 * camera XML, camera timecode, camera time zone; plus “Zeitbelege neu lesen” (re-read time evidence)
 * (`packages/media/src/import/import.ts`).
 * Works with invented metadata, without media files.
 */
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatPlainDateTimeMs, createPlainDateTimeMs, ProjectStore, resolveTimeline } from "@feldspur/core";
import { afterAll, describe, expect, it } from "vite-plus/test";
import {
  detectCreationTimeMeaning,
  isStampAtEndForDevice,
  END_STAMP_UNCERTAINTY_MS,
  refineClipTimes,
  formatOffset,
  parseTimecodeFrames,
  groupByTimecode,
  findTimecodeOffset,
} from "../../src/import/clip-times.ts";
import { getEvidenceFromFilename, getEvidenceFromMediaTags } from "../../src/import/evidence.ts";
import {
  applyImport,
  applyReread,
  scanPaths,
  isLocalStampLikely,
  type ImportCandidate,
} from "../../src/import/import.ts";
import type { MediaProbe } from "../../src/import/probe.ts";
import { runFFmpeg, getH264Args, hasFFmpeg } from "../fixtures.ts";

describe("creation_time: start or end?", () => {
  it("recognizes the end when file name + length match the stamp", () => {
    // Given: three Pixel clips whose name carries the start and whose stamp carries the end
    const [firstClip, secondClip, short] = createPixelEvidence();
    expect(detectCreationTimeMeaning(firstClip!)).toBe("end");
    expect(detectCreationTimeMeaning(secondClip!)).toBe("end");
    // Short, but name and stamp carry UTC: the narrow probe decides (issue #151).
    expect(detectCreationTimeMeaning(short!)).toBe("end");
  });

  it("reads all clips of the device as end, including the short ones", () => {
    // When: the clip times are refined
    const out = refineClipTimes(createPixelEvidence());
    // Then: every stamp counts as the end of recording
    for (const candidate of out) {
      expect(findCreationTime(candidate).atMediaMs).toBe(candidate.durationMs);
      expect(findCreationTime(candidate).uncertaintyMs).toBe(END_STAMP_UNCERTAINTY_MS);
      expect(findCreationTime(candidate).detail).toMatch(/Aufnahmeende/);
    }
  });

  it("leaves devices that write the start unchanged", () => {
    // Given: two clips whose stamp matches the start in the name
    const candidates = [
      createCandidate("VID_20260914_101441.mp4", probe(177_000, { creation_time: "2026-09-14T08:14:42.000000Z" }), "x"),
      createCandidate("VID_20260914_101905.mp4", probe(46_000, { creation_time: "2026-09-14T08:19:05.000000Z" }), "x"),
    ];
    // Name in local time, stamp in UTC: two hours apart, still recognized as start.
    expect(detectCreationTimeMeaning(candidates[0]!)).toBe("start");
    expect(refineClipTimes(candidates).map((candidate) => findCreationTime(candidate).atMediaMs)).toEqual([0, 0]);
  });

  it("follows what someone settled for the device, against what the files suggest", () => {
    // Given: a device whose clips look like start, and one whose clips look like end
    const starts = [
      createCandidate("VID_20260914_101441.mp4", probe(177_000, { creation_time: "2026-09-14T08:14:42.000000Z" }), "x"),
      createCandidate("VID_20260914_101905.mp4", probe(46_000, { creation_time: "2026-09-14T08:19:05.000000Z" }), "x"),
    ];
    // When: the first is settled as end and the second as start
    const asEnd = refineClipTimes(starts, () => "end");
    const asStart = refineClipTimes(createPixelEvidence(), (key) => (key === "model:pixel" ? "start" : "auto"));
    // Then: the setting wins
    expect(asEnd.map((candidate) => findCreationTime(candidate).atMediaMs)).toEqual([177_000, 46_000]);
    expect(asStart.map((candidate) => findCreationTime(candidate).atMediaMs)).toEqual([0, 0, 0]);
  });

  it("without time of day in the name: overlap reveals the end", () => {
    // Given: two clips without time of day in the name that would overlap if read as start
    const candidates = [
      createCandidate("CLIP0001.mp4", probe(177_000, { creation_time: "2026-09-14T08:17:41.000000Z" }), "y"),
      createCandidate("CLIP0002.mp4", probe(46_000, { creation_time: "2026-09-14T08:19:55.000000Z" }), "y"),
    ];
    // Then: the device writes the end
    expect(isStampAtEndForDevice(candidates)).toBe(true);
    // When: the clips do not overlap, then it stays at the start: no reason to assume anything else
    const apart = [
      createCandidate("CLIP0003.mp4", probe(60_000, { creation_time: "2026-09-14T08:00:00.000000Z" }), "z"),
      createCandidate("CLIP0004.mp4", probe(60_000, { creation_time: "2026-09-14T08:05:00.000000Z" }), "z"),
    ];
    expect(isStampAtEndForDevice(apart)).toBe(false);
  });

  it("a name exact to the minute and without a year decides where only one reading fits", () => {
    // Given: a recording of 52 s named after the minute it began in; the stamp falls just after its end
    const recording = (creationTime: string) =>
      createCandidate("21. Sept. um 11-42.m4a", probe(52_400, { creation_time: creationTime }), "recorder");
    expect(detectCreationTimeMeaning(recording("2026-09-21T09:43:54.000000Z"))).toBe("end");
    expect(detectCreationTimeMeaning(recording("2026-09-21T09:42:15.000000Z"))).toBe("start");
    // Both readings are near that minute: nothing is decided.
    expect(detectCreationTimeMeaning(recording("2026-09-21T09:43:00.000000Z"))).toBeNull();
    // When: it is collected
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-21", timeZone: "Europe/Berlin" });
    const [source] = applyImport(store, session.id, [recording("2026-09-21T09:43:54.000000Z")]).sources;
    // Then: it begins its length before the stamp, and the name does not contradict
    const placement = resolveTimeline(store.loadResolveInput(session.id)).placements.get(source!.id)!;
    expect(formatPlainDateTimeMs(placement.startPlainDateTimeMs)).toBe("2026-09-21T11:43:01.600");
    expect(placement.conflicts).toEqual([]);
    store.close();
  });

  it("Pixel: name in UTC, no local-time device, no overlap, no contradiction", () => {
    // Given: the three Pixel clips
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-14", timeZone: "Europe/Berlin" });
    const plan = createPixelEvidence();
    expect(isLocalStampLikely(refineClipTimes(plan), "Europe/Berlin")).toBe(false);
    // When: they are collected
    const result = applyImport(store, session.id, plan);
    // Then: the device is treated as UTC, the clips are placed one after another by file name, without contradiction
    expect(result.devicesCreated[0]!.timestampsAreUTC).toBe(true);
    const timeline = resolveTimeline(store.loadResolveInput(session.id));
    const [placementA, placementB, placementC] = result.sources.map((source) => timeline.placements.get(source.id)!);
    // Summer time: 08:14:41 UTC = 10:14:41 local time, to the millisecond from the name.
    expect(formatPlainDateTimeMs(placementA!.startPlainDateTimeMs)).toBe("2026-09-14T10:14:41.849");
    expect(placementA!.endPlainDateTimeMs!).toBeLessThan(placementB!.startPlainDateTimeMs);
    expect(placementB!.endPlainDateTimeMs!).toBeLessThan(placementC!.startPlainDateTimeMs);
    for (const placement of [placementA, placementB, placementC]) {
      expect(placement!.basis.kind).toBe("filename");
      expect(placement!.conflicts).toEqual([]);
    }
    store.close();
  });
});

describe("Camera XML", () => {
  it("reads the start of recording with the camera's time zone", () => {
    // Given: camera XML with start 10:18:27+01:00
    const xml =
      '<?xml version="1.0"?>\n<ClipMain><ClipContent><ClipMetadata><Access><CreationDate>2026-09-14T10:18:27+01:00</CreationDate></Access>' +
      "<Shoot><StartDate>2026-09-14T10:18:27+01:00</StartDate><EndDate>2026-09-14T10:19:26+01:00</EndDate></Shoot></ClipMetadata></ClipContent></ClipMain>";
    // When: the metadata is read
    const evidence = getEvidenceFromMediaTags(
      probe(59_040, { "com.panasonic.semi-pro.metadata.xml": xml, creation_time: "2026-09-14T09:18:27.000000Z" }),
    );
    // Then: one piece of evidence with the camera's time of day and the correct UTC
    expect(evidence).toHaveLength(1);
    expect(evidence[0]!.detail).toBe("Metadaten (Aufnahmebeginn, Kamera-XML, Zeitzone der Kamera +01:00)");
    expect(formatPlainDateTimeMs(evidence[0]!.plainDateTimeMs)).toBe("2026-09-14T10:18:27");
    expect(new Date(evidence[0]!.epochMs!).toISOString()).toBe("2026-09-14T09:18:27.000Z");
  });
});

describe("Camera timecode", () => {
  it.each`
    timecode         | framesPerSecond | frames                                 | scenario
    ${"10:34:39:08"} | ${50}           | ${(10 * 3600 + 34 * 60 + 39) * 50 + 8} | ${"valid"}
    ${"10:34:39:50"} | ${50}           | ${null}                                | ${"frame number too large"}
    ${"10:34:39;08"} | ${30}           | ${null}                                | ${"drop frame, not supported"}
  `("timecode $timecode at $framesPerSecond frames/s: $scenario", ({ timecode, framesPerSecond, frames }) => {
    expect(parseTimecodeFrames(timecode, framesPerSecond)).toBe(frames);
  });

  it("estimates the distance to the clock from several clips more narrowly than one second", () => {
    // Real distance 0:16:12.37; the clock truncates to whole seconds.
    const trueOffsetMs = -(16 * 60 + 12) * 1000 - 370;
    const createClip = (timecodeFromDayStartMs: number) => ({
      plainDateTimeMs: Math.floor((timecodeFromDayStartMs + trueOffsetMs) / 1000) * 1000,
      timecodeFromDayStartMs,
      frameMs: 20,
    });
    // When: only one clip is there, then no estimate
    const offsetFromOneClip = findTimecodeOffset([createClip(38_079_160)]);
    expect(offsetFromOneClip).toBeNull();
    // When: four clips are there, then the estimate is accurate to under 250 ms
    const offset = findTimecodeOffset([
      createClip(38_079_160),
      createClip(38_200_540),
      createClip(38_350_900),
      createClip(39_000_020),
    ])!;
    expect(Math.abs(offset.offsetMs - trueOffsetMs)).toBeLessThanOrEqual(offset.uncertaintyMs);
    expect(offset.uncertaintyMs).toBeLessThan(250);
  });

  it("tolerates clocks that spread a bit more than one second, and a reset timecode", () => {
    // Invented values following the pattern of a real camera: distance ≈ −1:16:12, spread a good 1.1 s.
    const parseAt = (timecode: string, deviceClockTime: string) => {
      const [hours, minutes, seconds, frames] = timecode.split(":").map(Number) as [number, number, number, number];
      const [clockHours, clockMinutes, clockSeconds] = deviceClockTime.split(":").map(Number) as [
        number,
        number,
        number,
      ];
      return {
        timecodeFromDayStartMs: ((hours * 60 + minutes) * 60 + seconds) * 1000 + frames * 20,
        plainDateTimeMs: ((clockHours * 60 + clockMinutes) * 60 + clockSeconds) * 1000,
        frameMs: 20,
      };
    };
    const day = [
      parseAt("10:34:39:08", "09:18:27"),
      parseAt("10:36:05:28", "09:19:53"),
      parseAt("10:38:37:46", "09:22:26"),
      parseAt("12:41:48:04", "11:25:36"),
      parseAt("12:44:10:38", "11:27:58"),
      parseAt("12:48:55:40", "11:32:43"),
      parseAt("13:57:13:02", "12:41:00"),
      // Reset afterwards: section of its own.
      parseAt("00:00:10:00", "13:00:00"),
      parseAt("00:05:10:10", "13:05:00"),
      // Single outlier without partner.
      parseAt("05:00:00:00", "14:00:00"),
    ];
    // When: sections are formed and the distance is estimated
    const groups = groupByTimecode(day);
    // Then: two sections without the outlier, distance −1:16:12 to within 150 ms
    expect(groups).toEqual([
      [0, 1, 2, 3, 4, 5, 6],
      [7, 8],
    ]);
    const offset = findTimecodeOffset(groups[0]!.map((position) => day[position]!))!;
    expect(offset.uncertaintyMs).toBeLessThanOrEqual(150);
    expect(Math.abs(offset.offsetMs - -4_572_000)).toBeLessThan(200);
  });

  it("discards timecode that only runs during recording", () => {
    // Rec run: every clip continues the counter where the last one stopped; the distance grows with every pause.
    expect(
      findTimecodeOffset([
        { plainDateTimeMs: 1_000_000, timecodeFromDayStartMs: 0, frameMs: 20 },
        { plainDateTimeMs: 1_300_000, timecodeFromDayStartMs: 60_000, frameMs: 20 },
      ]),
    ).toBeNull();
  });

  const folder = mkdtempSync(join(tmpdir(), "feldspur-timecode-"));
  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  it.skipIf(!hasFFmpeg())("places clips of a camera with free-running timecode frame-accurately", async () => {
    // Clock 10:18:27.4 / 10:25:03.9 / 10:40:12.62; timecode runs 0:16:12.16 ahead.
    const clips = [
      ["P001C001.MOV", "2026-09-14T09:18:27Z", "10:34:39:28"],
      ["P001C002.MOV", "2026-09-14T09:25:03Z", "10:41:16:03"],
      ["P001C003.MOV", "2026-09-14T09:40:12Z", "10:56:24:39"],
    ] as const;
    for (const [name, created, tc] of clips) {
      const xml = `<ClipMain><Device><Manufacturer>Test</Manufacturer><ModelName>X-1</ModelName></Device><Shoot><StartDate>${created.replace("Z", "+00:00")}</StartDate></Shoot></ClipMain>`;
      runFFmpeg(
        "-f",
        "lavfi",
        "-i",
        "testsrc2=size=64x36:rate=50:duration=1",
        ...getH264Args(),
        "-timecode",
        tc,
        "-metadata",
        `creation_time=${created}`,
        "-movflags",
        "use_metadata_tags",
        "-metadata",
        `com.panasonic.Semi-Pro.metadata.xml=${xml}`,
        join(folder, name),
      );
    }
    // When: the three clips are collected
    const plan = await scanPaths([folder]);
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-14", timeZone: "UTC" });
    const result = applyImport(store, session.id, plan);
    const timeline = resolveTimeline(store.loadResolveInput(session.id));
    const starts = result.sources
      .toSorted((a, b) => a.fileName.localeCompare(b.fileName))
      .map((source) => timeline.placements.get(source.id)!);
    // Then: the timecode places them to within 200 ms, and frame-accurately relative to each other
    for (const placement of starts) expect(placement.basis.detail).toMatch(/^Kamera-Timecode/);
    const expected = ["09:18:27.400", "09:25:03.900", "09:40:12.620"].map((plainTimeString) => {
      const [hours, minutes, seconds] = plainTimeString.split(":").map(Number) as [number, number, number];
      return createPlainDateTimeMs(2026, 9, 14, hours, minutes, Math.floor(seconds), Math.round((seconds % 1) * 1000));
    });
    starts.forEach((placement, index) =>
      expect(Math.abs(placement.startPlainDateTimeMs - expected[index]!)).toBeLessThanOrEqual(200),
    );
    // Among each other the distance is frame-accurate.
    expect(starts[1]!.startPlainDateTimeMs - starts[0]!.startPlainDateTimeMs).toBe(expected[1]! - expected[0]!);
    store.close();
  });
});

describe("Camera time zone", () => {
  it("reads the clock as written when the camera zone does not match the session", () => {
    const createCameraXml = (zone: string) =>
      `<ClipMain><Shoot><StartDate>2026-09-14T10:18:27${zone}</StartDate></Shoot></ClipMain>`;
    const createZonedCandidate = (zone: string, key: string) =>
      createCandidate(`P012C00${key}.MOV`, probe(59_040, { "x.metadata.xml": createCameraXml(zone) }), `cam${key}`);
    // Given: two cameras show 10:18:27, one with zone +01:00, one with +02:00 (like the session)
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-14", timeZone: "Europe/Berlin" });
    // When: they are collected
    const result = applyImport(store, session.id, [
      createZonedCandidate("+01:00", "1"),
      createZonedCandidate("+02:00", "2"),
    ]);
    // Then: only the matching camera is treated as UTC, and both are at 10:18:27
    const isUTCByMatchKey = Object.fromEntries(
      result.devicesCreated.map((device) => [device.matchKey, device.timestampsAreUTC]),
    );
    expect(isUTCByMatchKey).toEqual({ cam1: false, cam2: true });
    const timeline = resolveTimeline(store.loadResolveInput(session.id));
    // Both are at 10:18:27, as the cameras showed.
    for (const source of result.sources)
      expect(formatPlainDateTimeMs(timeline.placements.get(source.id)!.startPlainDateTimeMs)).toBe(
        "2026-09-14T10:18:27",
      );
    store.close();
  });
});

describe("Re-read time evidence", () => {
  it("adds timecode evidence, leaves manual entries and unchanged evidence alone", () => {
    const createTimecodeProbe = (created: string, tc: string) =>
      probe(1_000, { creation_time: created, timecode: tc }, { frameRate: { num: 50, den: 1 } });
    const fresh = [
      createCandidate("P001C001.MOV", createTimecodeProbe("2026-09-14T09:18:27.000000Z", "10:34:39:28"), "cam"),
      createCandidate("P001C002.MOV", createTimecodeProbe("2026-09-14T09:25:03.000000Z", "10:41:16:03"), "cam"),
    ];
    // State of an older version: only creation_time, no frame rate in the metadata.
    const oldCandidates = fresh.map((candidate) => ({
      ...candidate,
      metadata: { media: { ...(candidate.metadata.media as MediaProbe), frameRate: undefined } },
    }));
    // Given: two clips in the state of an older version, one piece of evidence switched off, one manual entry
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-14", timeZone: "UTC" });
    const result = applyImport(
      store,
      session.id,
      oldCandidates.map((oldCandidate) => ({
        ...oldCandidate,
        metadata: JSON.parse(JSON.stringify(oldCandidate.metadata)),
      })),
    );
    const [clipSource] = result.sources;
    const before = store.listEvidence(session.id);
    expect(before.some((evidence) => evidence.detail.startsWith("Kamera-Timecode"))).toBe(false);
    const disabledEvidence = before.find((evidence) => evidence.sourceId === clipSource!.id)!;
    store.setEvidenceEnabled(disabledEvidence.id, false);
    const manual = store.addEvidence({
      sourceId: clipSource!.id,
      evidenceKind: "manual",
      clock: "reference",
      atMediaMs: 0,
      plainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 9, 18, 30),
      uncertaintyMs: 1000,
      detail: "Von Hand",
    });
    // When: the time evidence is re-read
    const changed = applyReread(
      store,
      session.id,
      result.sources.map((source, index) => ({
        source,
        metadata: fresh[index]!.metadata,
        evidence: fresh[index]!.evidence,
      })),
    );
    // Then: two timecode pieces of evidence added, manual entry and switched-off evidence stay
    expect(changed).toBe(2);
    const after = store.listEvidence(session.id);
    expect(after.filter((evidence) => evidence.detail.startsWith("Kamera-Timecode"))).toHaveLength(2);
    expect(after.find((evidence) => evidence.id === manual.id)).toBeDefined();
    // Unchanged evidence: same identifier, stays switched off.
    expect(after.find((evidence) => evidence.id === disabledEvidence.id)?.enabled).toBe(false);
    expect((store.getSource(clipSource!.id).metadata.media as MediaProbe).frameRate).toEqual({ num: 50, den: 1 });
    // When: it is re-read once more, then there is nothing left to do
    const again = result.sources.map((source, index) => ({
      source: store.getSource(source.id),
      metadata: fresh[index]!.metadata,
      evidence: fresh[index]!.evidence,
    }));
    expect(applyReread(store, session.id, again)).toBe(0);
    store.close();
  });
});

describe("RC findings v0.3.0", () => {
  const getConflicts = (store: ProjectStore, sessionId: string) =>
    [...resolveTimeline(store.loadResolveInput(sessionId)).placements.values()].flatMap(
      (placement) => placement.conflicts,
    );

  it("short Pixel clip alone: stamp as end, no contradiction (issue #151)", () => {
    // Given: a single short Pixel clip, stamp 15 s after the name
    const candidate = createCandidate(
      "PXL_20260914_083000789.mp4",
      probe(15_000, { creation_time: "2026-09-14T08:30:16.000000Z" }),
    );
    expect(detectCreationTimeMeaning(candidate)).toBe("end");
    // When: the stamp matches the start, then even a short clip stays at the start
    const start = createCandidate(
      "PXL_20260914_083000789.mp4",
      probe(15_000, { creation_time: "2026-09-14T08:30:01.000000Z" }),
    );
    expect(detectCreationTimeMeaning(start)).toBe("start");
    // When: it is collected, then it is placed at the time in the name, without contradiction
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-14", timeZone: "Europe/Berlin" });
    const result = applyImport(store, session.id, [candidate]);
    const placement = resolveTimeline(store.loadResolveInput(session.id)).placements.get(result.sources[0]!.id)!;
    expect(formatPlainDateTimeMs(placement.startPlainDateTimeMs)).toBe("2026-09-14T10:30:00.789");
    expect(getConflicts(store, session.id)).toEqual([]);
    store.close();
  });

  it("collected bit by bit: end of recording as when collecting all at once (issue #150)", () => {
    // Given: two renamed parts of an interview that are collected individually
    const parts = [
      createCandidate(
        "Interview_Teil1.mp4",
        probe(120_000, { creation_time: "2026-09-14T08:42:00.000000Z" }),
        "renamed",
      ),
      createCandidate(
        "Interview_Teil2.mp4",
        probe(90_000, { creation_time: "2026-09-14T08:43:35.000000Z" }),
        "renamed",
      ),
    ];
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-14", timeZone: "Europe/Berlin" });
    // When: part 1 comes alone, then it stays at the start
    const first = applyImport(store, session.id, [parts[0]!]);
    expect(first.refreshed).toBe(0);
    // When: part 2 is added
    const second = applyImport(store, session.id, [parts[1]!]);
    // Then: part 1 is updated: together with part 2 the clips only overlap if the stamp were the start
    expect(second.refreshed).toBe(1);
    const timeline = resolveTimeline(store.loadResolveInput(session.id));
    const [placementA, placementB] = [first.sources[0]!, second.sources[0]!].map((source) =>
      timeline.placements.get(source.id)!,
    );
    expect(formatPlainDateTimeMs(placementA!.startPlainDateTimeMs)).toBe("2026-09-14T10:40:00");
    expect(formatPlainDateTimeMs(placementB!.startPlainDateTimeMs)).toBe("2026-09-14T10:42:05");
    expect(placementA!.basis.detail).toMatch(/Aufnahmeende/);
    // When: the same file comes once more, then it is a duplicate and does not count as a third clip
    const again = applyImport(store, session.id, [parts[1]!]);
    expect(again.duplicates).toHaveLength(1);
    expect(again.refreshed).toBe(0);
    store.close();
  });

  it("collected bit by bit: camera timecode for all clips (issue #150)", () => {
    const createTimecodeProbe = (created: string, tc: string) =>
      probe(60_000, { creation_time: created, timecode: tc }, { frameRate: { num: 50, den: 1 } });
    const clips = [
      createCandidate("P001C001.MOV", createTimecodeProbe("2026-09-14T09:18:27.000000Z", "10:34:39:28"), "cam"),
      createCandidate("P001C002.MOV", createTimecodeProbe("2026-09-14T09:25:03.000000Z", "10:41:16:03"), "cam"),
      createCandidate("P001C003.MOV", createTimecodeProbe("2026-09-14T09:40:12.000000Z", "10:56:24:35"), "cam"),
    ];
    // When: three clips with timecode are collected individually
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-14", timeZone: "UTC" });
    for (const candidate of clips)
      applyImport(store, session.id, [JSON.parse(JSON.stringify(candidate)) as ImportCandidate]);
    // Then: all three have a timecode piece of evidence from all clips
    const timecodeEvidence = store
      .listEvidence(session.id)
      .filter((evidence) => evidence.detail.startsWith("Kamera-Timecode"));
    expect(timecodeEvidence).toHaveLength(3);
    for (const evidence of timecodeEvidence) expect(evidence.detail).toMatch(/aus 3 Clips/);
    // Raw value: distance relative to the day, not milliseconds since 1970 (issue #154).
    for (const evidence of timecodeEvidence) expect(evidence.raw).toMatch(/uhr−timecode=−1:16:1\d\.\d$/);
    store.close();
  });

  it("older state of a device stays untouched until “Zeitbelege neu lesen” (re-read time evidence)", () => {
    const oldCandidate = createCandidate(
      "Interview_Teil1.mp4",
      probe(120_000, { creation_time: "2026-09-14T08:42:00.000000Z" }),
      "r",
    );
    const store = ProjectStore.open(":memory:");
    const session = store.addSession({ title: "Test", date: "2026-09-14", timeZone: "Europe/Berlin" });
    // Evidence as an older version might have stored it (different wording).
    applyImport(store, session.id, [
      {
        ...oldCandidate,
        evidence: oldCandidate.evidence.map((evidence) => ({ ...evidence, detail: "Metadaten alt" })),
      },
    ]);
    // When: a new clip is added
    const newCandidate = createCandidate(
      "Interview_Teil2.mp4",
      probe(90_000, { creation_time: "2026-09-14T08:43:35.000000Z" }),
      "r",
    );
    // Then: the old evidence stays until someone chooses “Zeitbelege neu lesen” (re-read time evidence)
    expect(applyImport(store, session.id, [newCandidate]).refreshed).toBe(0);
    expect(store.listEvidence(session.id).some((evidence) => evidence.detail === "Metadaten alt")).toBe(true);
    store.close();
  });

  it.each`
    distanceMs                           | text            | scenario
    ${-972_160}                          | ${"−0:16:12.2"} | ${"negative"}
    ${Date.UTC(2026, 8, 14) - 972_160}   | ${"−0:16:12.2"} | ${"ms since 1970, negative"}
    ${Date.UTC(2026, 8, 14) + 3_600_000} | ${"+1:00:00.0"} | ${"ms since 1970, positive"}
    ${86_400_000 - 59_960}               | ${"−0:01:00.0"} | ${"just under a day"}
  `(
    "formats the distance clock − timecode relative to the day: $scenario → $text (issue #154)",
    ({ distanceMs, text }) => {
      expect(formatOffset(distanceMs)).toBe(text);
    },
  );
});

function createPixelEvidence() {
  return [
    createCandidate("PXL_20260914_081441849.mp4", probe(177_040, { creation_time: "2026-09-14T08:17:41.000000Z" })),
    createCandidate("PXL_20260914_081905477.mp4", probe(46_642, { creation_time: "2026-09-14T08:19:55.000000Z" })),
    createCandidate("PXL_20260914_082301120.mp4", probe(8_200, { creation_time: "2026-09-14T08:23:11.000000Z" })),
  ];
}

// Invented recordings following the pattern of a Pixel phone: name = start in UTC, creation_time = end (+ ~2 s).
function probe(durationMs: number, tags: Record<string, string>, extra: Partial<MediaProbe> = {}): MediaProbe {
  return {
    durationMs,
    hasVideo: true,
    hasAudio: true,
    tags,
    formatName: "mov,mp4",
    ...extra,
  };
}

function createCandidate(fileName: string, probe: MediaProbe, deviceKey = "model:pixel"): ImportCandidate {
  return {
    path: `/feld/${fileName}`,
    fileName,
    sizeBytes: 1,
    sha256: createHash("sha256").update(fileName).digest("hex"),
    sourceKind: "video",
    durationMs: probe.durationMs,
    metadata: { media: probe },
    deviceKey,
    deviceLabel: "Testhandy",
    evidence: [...getEvidenceFromMediaTags(probe), ...getFilenameEvidence(fileName, probe)],
    warnings: [],
    pdfPageCount: null,
  };
}

/** As when collecting: a name without a year takes it from the metadata. */
function getFilenameEvidence(fileName: string, probe: MediaProbe) {
  const metadataPlainDateTimeMs = getEvidenceFromMediaTags(probe)[0]?.plainDateTimeMs;
  return getEvidenceFromFilename(fileName, { metadataPlainDateTimeMs });
}

function findCreationTime(candidate: ImportCandidate) {
  return candidate.evidence.find((evidence) => evidence.raw.startsWith("creation_time="))!;
}

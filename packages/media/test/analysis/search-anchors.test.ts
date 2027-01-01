/**
 * Which recordings the search for anchors compares, and what it says when there is nothing to compare
 * (`packages/media/src/analysis/sync.ts`). With made-up envelopes instead of files.
 */
import { ProjectStore, resolveTimeline, type Id } from "@feldspur/core";
import { toMilliseconds, toPlainDateTimeMs } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { Envelope } from "../../src/analysis/audio.ts";
import { searchAnchors } from "../../src/analysis/sync.ts";

const ENVELOPE_RATE = 100;
/** The recorder runs for five minutes from 10:00, the camera for one minute from 10:02. */
const RECORDER_DURATION_MS = toMilliseconds({ minutes: 5 });
const CLIP_DURATION_MS = toMilliseconds({ minutes: 1 });
const CLIP_START_IN_RECORDER_MS = toMilliseconds({ minutes: 2 });
/** How far the camera's clock really runs ahead. */
const CAMERA_AHEAD_MS = 47_000;
const RECORDER_START_MS = toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-14T10:00"));

let store: ProjectStore;
let sessionId: Id;
let envelopes: Map<Id, Envelope>;
beforeEach(() => {
  store = ProjectStore.open(":memory:");
  sessionId = store.addSession({ title: "Suche", date: "2026-09-14" }).id;
  envelopes = new Map();
});
afterEach(() => store.close());

describe("search for anchors", () => {
  it("measures a clock again once its anchor is deleted", () => {
    // Given: a camera synced by the anchor the search found
    const { recording, clip } = addRecorderAndCamera();
    const anchor = store.addAnchor({
      sessionId,
      kind: "audio-correlation",
      a: { sourceId: recording.id, atMediaMs: CLIP_START_IN_RECORDER_MS },
      b: { sourceId: clip.id, atMediaMs: 0 },
    });
    expect(search()).toEqual({ proposals: [], anchorSearchIssue: { issueKind: "everyClockAnchored" } });

    // When
    store.deleteAnchor(anchor.id);

    // Then
    expectCameraMeasured();
  });

  it("measures a clock whose offset was typed or taken for right, though it counts as synced", () => {
    // Given: “Uhr stimmt” for the camera, which really runs 47 s ahead
    const { camera } = addRecorderAndCamera();
    store.updateDevice(camera.id, { offsetBasis: "manual", clockOffsetMs: 0 });

    // Then
    expectCameraMeasured();
  });

  it("measures a clock whose offset only follows from an announced time, also for a confirmed recording", () => {
    // Given: a time announced in the clip, rounded to the minute, and the clip's place confirmed
    const { camera, clip } = addRecorderAndCamera();
    const startPlainDateTimeMs = RECORDER_START_MS + CLIP_START_IN_RECORDER_MS;
    addEvidence(clip.id, "spoken", "reference", startPlainDateTimeMs, 60_000);
    addEvidence(clip.id, "checked", "reference", startPlainDateTimeMs, 0);
    expect(resolveTimeline(store.loadResolveInput(sessionId)).deviceClocks.get(camera.id)!.basis).toBe("spoken");

    // Then
    expectCameraMeasured();
  });

  it("does not measure two estimated clocks against each other", () => {
    // Given: the recorder is no longer the reference, and both offsets are typed
    const { recorder, camera } = addRecorderAndCamera();
    const watch = store.addDevice({ sessionId, label: "Armbanduhr" });
    store.setReferenceDevice(watch.id);
    store.updateDevice(recorder.id, { offsetBasis: "manual", clockOffsetMs: 0 });
    store.updateDevice(camera.id, { offsetBasis: "manual", clockOffsetMs: 0 });

    // Then
    expect(search()).toEqual({
      proposals: [],
      anchorSearchIssue: { issueKind: "referenceWithoutSound", deviceId: watch.id },
    });
  });

  it.each`
    sharpSoundCount | foundOffsetMs | estimatedOffsetMs | isSuggested | reason
    ${1}            | ${47_000}     | ${350_000}        | ${false}    | ${"a single sharp sound minutes from the estimate is chance"}
    ${1}            | ${47_000}     | ${20_000}         | ${true}     | ${"a single sharp sound close to the estimate may be the moment"}
    ${2}            | ${47_000}     | ${350_000}        | ${true}     | ${"two sharp sounds with the same distance are none by chance"}
    ${1}            | ${47_000}     | ${null}           | ${true}     | ${"without an estimate a single sharp sound is the only clue"}
  `(
    "beside an estimate of $estimatedOffsetMs ms, $sharpSoundCount sharp sound(s) that say $foundOffsetMs ms are suggested: $isSuggested ($reason)",
    ({ sharpSoundCount, foundOffsetMs, estimatedOffsetMs, isSuggested }) => {
      // Given: tracks that share nothing but their sharp sounds
      const { camera, recording, clip } = addRecorderAndCamera();
      const sharpSoundsInClipMs = [20_000, 33_000].slice(0, sharpSoundCount);
      const sharpSoundsInRecorderMs = sharpSoundsInClipMs.map(
        (sharpSoundMs) => CLIP_START_IN_RECORDER_MS + sharpSoundMs,
      );
      envelopes.set(recording.id, createMurmurWithSharpSounds(RECORDER_DURATION_MS, sharpSoundsInRecorderMs, 11));
      envelopes.set(clip.id, createMurmurWithSharpSounds(CLIP_DURATION_MS, sharpSoundsInClipMs, 23));
      if (estimatedOffsetMs !== null)
        store.updateDevice(camera.id, { offsetBasis: "manual", clockOffsetMs: estimatedOffsetMs });

      // When
      const { proposals, anchorSearchIssue } = search();

      // Then: the tracks were compared either way
      expect(anchorSearchIssue).toBeNull();
      expect(proposals.map(({ method, votes }) => ({ method, votes }))).toEqual(
        isSuggested ? [{ method: "sharp-sound", votes: sharpSoundCount }] : [],
      );
      if (isSuggested) expect(proposals[0]!.impliedDeviceOffsetMs).toBe(foundOffsetMs);
    },
  );

  it.each`
    estimatedOffsetMs | estimateUncertainty | isSuggested | reason
    ${300_000}        | ${{ minutes: 5 }}   | ${true}     | ${"four minutes away lies within ± 5 min"}
    ${300_000}        | ${{ minutes: 3 }}   | ${false}    | ${"four minutes away lies outside ± 3 min"}
    ${100_000}        | ${{ seconds: 1 }}   | ${true}     | ${"a time is said to the minute, however exact it claims to be"}
    ${110_000}        | ${{ seconds: 1 }}   | ${false}    | ${"beyond that minute the exact estimate counts"}
    ${640_000}        | ${{ hours: 1 }}     | ${true}     | ${"just within the ten minutes that are searched"}
    ${660_000}        | ${{ hours: 1 }}     | ${false}    | ${"further than ten minutes away nothing is searched"}
  `(
    "a single sharp sound that says 47 s beside an estimate of $estimatedOffsetMs ms is suggested: $isSuggested ($reason)",
    ({ estimatedOffsetMs, estimateUncertainty, isSuggested }) => {
      // Given: tracks that share nothing but one sharp sound, and an estimate that says how exact it is
      const { camera, recording, clip } = addRecorderAndCamera();
      envelopes.set(
        recording.id,
        createMurmurWithSharpSounds(RECORDER_DURATION_MS, [CLIP_START_IN_RECORDER_MS + 20_000], 11),
      );
      envelopes.set(clip.id, createMurmurWithSharpSounds(CLIP_DURATION_MS, [20_000], 23));
      store.updateDevice(camera.id, {
        offsetBasis: "manual",
        clockOffsetMs: estimatedOffsetMs,
        clockOffsetUncertaintyMs: toMilliseconds(estimateUncertainty),
      });

      // Then
      expect(search().proposals).toHaveLength(isSuggested ? 1 : 0);
    },
  );

  it("chooses the sharp sound nearest to the present place for a recording without a device", () => {
    // Given: a clip without a device that has a clock time of its own, 10:02:47. Its one sharp sound, at 0:20, could be
    // any of three in the recorder
    const { recording, clip } = addRecorderAndCamera();
    store.updateSource(clip.id, { deviceId: null });
    const sharpSoundsInRecorderMs = [60_000, 180_000, 270_000];
    envelopes.set(recording.id, createMurmurWithSharpSounds(RECORDER_DURATION_MS, sharpSoundsInRecorderMs, 11));
    envelopes.set(clip.id, createMurmurWithSharpSounds(CLIP_DURATION_MS, [20_000], 23));

    // Then
    expect(search().proposals).toMatchObject([
      { method: "sharp-sound", refAtMediaMs: 180_000, atMediaMs: 20_000, impliedDeviceOffsetMs: null },
    ]);
  });

  it("does not suggest a vague likeness of the tracks far from the estimate, but close to it", () => {
    // Given: something much like the clip's sound comes a second time, a minute and a half later
    const { camera, recording, clip } = addRecorderAndCamera();
    const recorderLevelsDb = envelopes.get(recording.id)!.db;
    const ownNoiseDb = createMarketNoise(CLIP_DURATION_MS, 99).db;
    const repetitionStartIndex = ((CLIP_START_IN_RECORDER_MS + 90_000) / 1000) * ENVELOPE_RATE;
    recorderLevelsDb.set(
      envelopes.get(clip.id)!.db.map((levelDb, index) => 0.6 * levelDb + 0.4 * ownNoiseDb[index]!),
      repetitionStartIndex,
    );
    store.updateDevice(camera.id, { offsetBasis: "manual", clockOffsetMs: 20_000 });
    const [closeProposal] = search().proposals;
    expect(closeProposal).toMatchObject({ method: "audio-correlation", confidence: "low" });

    // When: the estimate is five minutes away
    store.updateDevice(camera.id, { clockOffsetMs: 350_000 });

    // Then
    expect(search()).toEqual({ proposals: [], anchorSearchIssue: null });
  });

  it("names the recording of the reference clock that has no time of day", () => {
    // Given
    const { recording } = addRecorderAndCamera({ isRecorderTimed: false });

    // Then
    expect(search()).toEqual({
      proposals: [],
      anchorSearchIssue: { issueKind: "referenceUntimed", sourceIds: [recording.id] },
    });

    // When: a rough time is entered for it
    addEvidence(recording.id, "manual", "reference", RECORDER_START_MS, 60_000);

    // Then
    expectCameraMeasured();
  });

  it("says that there is no sound, or sound from one device only", () => {
    // Given
    const { clip } = addRecorderAndCamera();
    envelopes.delete(clip.id);
    // Then
    expect(search().anchorSearchIssue).toEqual({ issueKind: "oneDeviceWithSound" });

    // When
    envelopes.clear();
    // Then
    expect(search().anchorSearchIssue).toEqual({ issueKind: "noSound" });
  });
});

/** The search finds the camera's offset, and accepting what it found syncs the clock by the anchor. */
function expectCameraMeasured() {
  const { proposals, anchorSearchIssue } = search();
  expect(anchorSearchIssue).toBeNull();
  expect(proposals).toHaveLength(1);
  const [proposal] = proposals;
  expect(Math.abs(proposal!.impliedDeviceOffsetMs! - CAMERA_AHEAD_MS)).toBeLessThan(20);
  store.addAnchor({
    sessionId,
    kind: proposal!.method,
    a: { sourceId: proposal!.refSourceId, atMediaMs: proposal!.refAtMediaMs },
    b: { sourceId: proposal!.sourceId, atMediaMs: proposal!.atMediaMs },
  });
  const camera = store.listDevices(sessionId).find((device) => device.label === "Kamera")!;
  expect(resolveTimeline(store.loadResolveInput(sessionId)).deviceClocks.get(camera.id)!.basis).toBe("anchor");
}

function search() {
  const input = store.loadResolveInput(sessionId);
  return searchAnchors({ ...input, resolvedTimeline: resolveTimeline(input), envelopes });
}

/** The recorder as the reference and a camera whose clip holds the third minute of the recorder's sound. */
function addRecorderAndCamera({ isRecorderTimed = true } = {}) {
  const recorder = store.addDevice({ sessionId, label: "Rekorder", isReference: true, offsetBasis: "reference" });
  const camera = store.addDevice({ sessionId, label: "Kamera" });
  const recording = addRecording(recorder.id, "audio", "ZOOM0001.WAV", RECORDER_DURATION_MS);
  const clip = addRecording(camera.id, "video", "C0001.MP4", CLIP_DURATION_MS);
  if (isRecorderTimed) addEvidence(recording.id, "metadata", "device", RECORDER_START_MS, 1_000);
  addEvidence(clip.id, "metadata", "device", RECORDER_START_MS + CLIP_START_IN_RECORDER_MS + CAMERA_AHEAD_MS, 1_000);
  const recorderEnvelope = createMarketNoise(RECORDER_DURATION_MS);
  envelopes.set(recording.id, recorderEnvelope);
  const clipStartIndex = (CLIP_START_IN_RECORDER_MS / 1000) * ENVELOPE_RATE;
  const clipLength = (CLIP_DURATION_MS / 1000) * ENVELOPE_RATE;
  envelopes.set(clip.id, {
    rate: ENVELOPE_RATE,
    db: recorderEnvelope.db.slice(clipStartIndex, clipStartIndex + clipLength),
  });
  return { recorder, camera, recording, clip };
}

function addRecording(deviceId: Id, sourceKind: "audio" | "video", fileName: string, durationMs: number) {
  const sha256 = fileName.length.toString(16).padStart(64, "0");
  const file = { originalPath: `/feld/${fileName}`, fileName, sizeBytes: 1, sha256, metadata: {} };
  return store.addSource({ sessionId, deviceId, sourceKind, durationMs, ...file });
}

function addEvidence(
  sourceId: Id,
  evidenceKind: "metadata" | "spoken" | "checked" | "manual",
  clock: "device" | "reference",
  plainDateTimeMs: number,
  uncertaintyMs: number,
) {
  store.addEvidence({ sourceId, evidenceKind, clock, plainDateTimeMs, uncertaintyMs, detail: "" });
}

/** Voices and clatter: loud and quiet stretches of uneven length, the same at every run. */
function createMarketNoise(durationMs: number, firstSeed = 7): Envelope {
  const db = new Float32Array((durationMs / 1000) * ENVELOPE_RATE);
  let seed = firstSeed;
  const getNextFraction = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
  for (let index = 0; index < db.length;) {
    const stretchLength = 10 + Math.floor(getNextFraction() * 60);
    db.fill(-60 + getNextFraction() * 45, index, index + stretchLength);
    index += stretchLength;
  }
  return { rate: ENVELOPE_RATE, db };
}

/** Quiet background noise, different for each seed, with sharp sounds at these positions in the file. */
function createMurmurWithSharpSounds(durationMs: number, sharpSoundsAtMs: number[], seed: number): Envelope {
  const db = createMarketNoise(durationMs, seed).db.map((levelDb) => -70 + (levelDb + 60) * (2 / 3));
  for (const sharpSoundAtMs of sharpSoundsAtMs) db[(sharpSoundAtMs / 1000) * ENVELOPE_RATE] = -28;
  return { rate: ENVELOPE_RATE, db };
}

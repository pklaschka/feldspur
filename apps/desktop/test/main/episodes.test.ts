/**
 * Adjusting episodes by hand (`apps/desktop/src/main/session/episodes.ts`): dragging a boundary on the timeline and a short
 * episode around a loud spot are stored as stretches in the recordings running there, counted from the start of each
 * file, so they move along when the clocks are synced again. Checked against the main process without UI.
 */
import { createHash } from "node:crypto";
import { ProjectStore } from "@feldspur/core";
import { createPlainDateTimeMs, MINUTE_DURATION_MS } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { addEpisodeAround, getTimelineEnvelopes, moveEpisodeEdge } from "../../src/main/session/episodes.ts";

let store: ProjectStore;
let sessionId: string;
beforeEach(() => {
  store = ProjectStore.open(":memory:");
  sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", place: "", extra: {} }).id;
});
afterEach(() => store.close());

describe("moving a boundary of an episode", () => {
  it("adds the stretch to the recording running there, counted from the start of the file", () => {
    // Given: a recorder that runs from 10:00 to 10:30
    const recorderId = addRecording("Rekorder", getPlainDateTimeMs(10, 0), 30 * MINUTE_DURATION_MS);
    // When: the end of an episode is dragged from 10:05 to 10:07
    moveEpisodeEdge(store, sessionId, "end", getPlainDateTimeMs(10, 5), getPlainDateTimeMs(10, 7));
    // Then: minutes 5 to 7 of the file belong to the episodes
    expect(getEdits()).toEqual([
      { sourceId: recorderId, fromMediaMs: 5 * MINUTE_DURATION_MS, toMediaMs: 7 * MINUTE_DURATION_MS, mode: "include" },
    ]);
  });

  it("removes the stretch when the episode becomes shorter", () => {
    // Given: a recorder that runs from 10:00 to 10:30
    const recorderId = addRecording("Rekorder", getPlainDateTimeMs(10, 0), 30 * MINUTE_DURATION_MS);
    // When: the start of an episode is dragged from 10:05 to 10:06
    moveEpisodeEdge(store, sessionId, "start", getPlainDateTimeMs(10, 5), getPlainDateTimeMs(10, 6));
    // Then: minute 5 to 6 of the file is left out
    expect(getEdits()).toEqual([
      { sourceId: recorderId, fromMediaMs: 5 * MINUTE_DURATION_MS, toMediaMs: 6 * MINUTE_DURATION_MS, mode: "exclude" },
    ]);
  });

  it("stores the stretch in every recording running there, each within its own file", () => {
    // Given: a recorder from 10:00 to 10:10 and a camera from 10:08 to 10:20
    const recorderId = addRecording("Rekorder", getPlainDateTimeMs(10, 0), 10 * MINUTE_DURATION_MS);
    const cameraId = addRecording("Kamera", getPlainDateTimeMs(10, 8), 12 * MINUTE_DURATION_MS);
    // When: the end of an episode is dragged from 10:06 to 10:12
    moveEpisodeEdge(store, sessionId, "end", getPlainDateTimeMs(10, 6), getPlainDateTimeMs(10, 12));
    // Then: the recorder gets the stretch up to its end, the camera the stretch from its start (in any order)
    expect(getEdits()).toHaveLength(2);
    expect(getEdits()).toEqual(
      expect.arrayContaining([
        {
          sourceId: recorderId,
          fromMediaMs: 6 * MINUTE_DURATION_MS,
          toMediaMs: 10 * MINUTE_DURATION_MS,
          mode: "include",
        },
        { sourceId: cameraId, fromMediaMs: 0, toMediaMs: 4 * MINUTE_DURATION_MS, mode: "include" },
      ]),
    );
  });

  it("cannot enlarge an episode where no recording runs", () => {
    // Given: a recorder that runs from 10:00 to 10:10
    addRecording("Rekorder", getPlainDateTimeMs(10, 0), 10 * MINUTE_DURATION_MS);
    // When: the end of an episode is dragged out into the time after it
    const movingOut = () =>
      moveEpisodeEdge(store, sessionId, "end", getPlainDateTimeMs(10, 12), getPlainDateTimeMs(10, 15));
    // Then: the main process says there is nothing to add, and nothing is stored
    expect(movingOut).toThrow("main/episodes.noRecordingThere");
    expect(getEdits()).toEqual([]);
  });

  it.each`
    edge       | episodeChange
    ${"end"}   | ${"grows"}
    ${"start"} | ${"shrinks"}
  `("stores nothing for a slip of the pointer: the episode $episodeChange by less than half a second", ({ edge }) => {
    // Given: a recorder that runs from 10:00 to 10:30
    addRecording("Rekorder", getPlainDateTimeMs(10, 0), 30 * MINUTE_DURATION_MS);
    // When: a boundary moves by less than half a second
    moveEpisodeEdge(store, sessionId, edge, getPlainDateTimeMs(10, 5), getPlainDateTimeMs(10, 5) + 300);
    // Then: no adjustment and no complaint
    expect(getEdits()).toEqual([]);
  });

  it("refuses a boundary that is not a number as a fault of the caller", () => {
    addRecording("Rekorder", getPlainDateTimeMs(10, 0), 30 * MINUTE_DURATION_MS);
    expect(() => moveEpisodeEdge(store, sessionId, "end", Number.NaN, getPlainDateTimeMs(10, 7))).toThrow(
      expect.objectContaining({ kind: "bug" }),
    );
  });
});

describe("a short episode around a loud spot", () => {
  it("takes 15 seconds before and after the spot from the recording running there", () => {
    // Given: a recorder that runs from 10:00 to 10:30
    const recorderId = addRecording("Rekorder", getPlainDateTimeMs(10, 0), 30 * MINUTE_DURATION_MS);
    // When: a loud spot at 10:12 becomes an episode
    addEpisodeAround(store, sessionId, getPlainDateTimeMs(10, 12));
    // Then: 10:11:45 to 10:12:15 belongs to the episodes
    expect(getEdits()).toEqual([
      {
        sourceId: recorderId,
        fromMediaMs: 12 * MINUTE_DURATION_MS - 15_000,
        toMediaMs: 12 * MINUTE_DURATION_MS + 15_000,
        mode: "include",
      },
    ]);
  });

  it("starts at the beginning of the file for a spot right after it starts", () => {
    // Given: a recorder that starts at 10:00
    const recorderId = addRecording("Rekorder", getPlainDateTimeMs(10, 0), 30 * MINUTE_DURATION_MS);
    // When: a loud spot five seconds in becomes an episode
    addEpisodeAround(store, sessionId, getPlainDateTimeMs(10, 0, 5));
    // Then: the stretch begins with the file
    expect(getEdits()).toEqual([{ sourceId: recorderId, fromMediaMs: 0, toMediaMs: 20_000, mode: "include" }]);
  });

  it("says so when no recording runs at the spot", () => {
    addRecording("Rekorder", getPlainDateTimeMs(10, 0), 10 * MINUTE_DURATION_MS);
    expect(() => addEpisodeAround(store, sessionId, getPlainDateTimeMs(11, 0))).toThrow("main/episodes.noRecordingAt");
  });
});

describe("envelopes for the timeline", () => {
  it("keep the loudest of every quarter second", () => {
    // Given: a recording analysed with 8 values per second
    const recorderId = addRecording("Rekorder", getPlainDateTimeMs(10, 0), 1000);
    store.saveAudioAnalysis({
      sourceId: recorderId,
      envelope: new Uint8Array([10, 30, 20, 5, 0, 0, 250, 1]),
      envelopeRate: 8,
      noiseFloorDb: -60,
      idle: [],
      loudInIdle: [],
      version: 1,
      analyzedAt: "2026-09-14T12:00:00.000Z",
    });
    // When
    const envelopes = getTimelineEnvelopes(store, sessionId);
    // Then: four values per second, each the loudest of its two
    expect(envelopes[recorderId]).toEqual({ rate: 4, loudnessValues: new Uint8Array([30, 20, 0, 250]) });
  });
});

function getPlainDateTimeMs(hour: number, minute: number, second = 0) {
  return createPlainDateTimeMs(2026, 9, 14, hour, minute, second);
}

/** A recording with a time typed by hand (reference time) that starts at `startPlainDateTimeMs`, `durationMs` long. */
function addRecording(label: string, startPlainDateTimeMs: number, durationMs: number): string {
  const deviceId = store.addDevice({ sessionId, label }).id;
  const sourceId = store.addSource({
    sessionId,
    deviceId,
    sourceKind: "audio",
    fileName: `${label}.WAV`,
    originalPath: `/raw/${label}.WAV`,
    sizeBytes: 1,
    sha256: createHash("sha256").update(label).digest("hex"),
    durationMs,
  }).id;
  store.addEvidence({
    sourceId,
    evidenceKind: "manual",
    clock: "reference",
    plainDateTimeMs: startPlainDateTimeMs,
    uncertaintyMs: 1000,
    detail: "Von Hand",
  });
  return sourceId;
}

/** The stored adjustments, by recording, without id and time of creation. */
function getEdits() {
  return store.listEpisodeEdits(sessionId).map(({ sourceId, fromMediaMs, toMediaMs, mode }) => ({
    sourceId,
    fromMediaMs,
    toMediaMs,
    mode,
  }));
}

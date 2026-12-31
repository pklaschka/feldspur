/**
 * Videos without an audio track in the session view (`apps/desktop/src/main/view/view.ts`): they do not count as not
 * measured, so the note at the episodes goes away. Also the size of a video's picture, from the same notes of ffprobe.
 * Checked against the main process without UI or FFmpeg.
 */
import { createHash } from "node:crypto";
import { ProjectStore } from "@feldspur/core";
import { createPlainDateTimeMs, MINUTE_DURATION_MS } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { getSessionView } from "../../../src/main/view/view.ts";
import { areEpisodesProvisional } from "../../../src/renderer/files/fileTasks.ts";

let store: ProjectStore;
let sessionId: string;
beforeEach(() => {
  store = ProjectStore.open(":memory:");
  sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", place: "", extra: {} }).id;
  store.updateSession(sessionId, { episodes: true });
});
afterEach(() => store.close());

describe("the size of a video's picture", () => {
  it("comes from what ffprobe said when the video was collected, and is unknown without that", () => {
    addVideo("Ton", true);
    const [unmeasuredVideo] = getSessionView(store, sessionId).sources;
    expect(unmeasuredVideo!.pictureSize).toBeNull();
    // When: ffprobe named width and height
    store.updateSource(unmeasuredVideo!.id, { metadata: { media: { hasAudio: true, width: 1920, height: 1080 } } });
    // Then
    const [measuredVideo] = getSessionView(store, sessionId).sources;
    expect(measuredVideo!.pictureSize).toEqual({ widthPx: 1920, heightPx: 1080 });
  });
});

describe("videos without an audio track", () => {
  it("leave nothing to measure when there are no other recordings: the episodes are there", () => {
    // Given
    addVideo("Stumm", false);
    // When
    const sessionView = getSessionView(store, sessionId);
    // Then
    expect(sessionView.recordingWithSoundCount).toBe(0);
    expect(sessionView.episodes).toHaveLength(1);
    expect(areEpisodesProvisional(sessionView)).toBe(false);
  });

  it("say that they have no audible sound instead of asking to be measured", () => {
    addVideo("Stumm", false);
    const [soundlessVideo] = getSessionView(store, sessionId).sources;
    expect(soundlessVideo!.volume).toMatchObject({ isVolumeLevelMeasured: true, volumeLevelDb: null });
  });

  it("do not hide that another recording still has to be measured", () => {
    // Given
    addVideo("Stumm", false);
    addVideo("Ton", true);
    // When
    const sessionView = getSessionView(store, sessionId);
    // Then: only the one with sound counts
    expect(sessionView).toMatchObject({ recordingWithSoundCount: 1, analyzedCount: 0, episodes: null });
    expect(areEpisodesProvisional(sessionView)).toBe(true);
  });
});

/** A ten-minute video from 10:00 whose `metadata` holds what ffprobe said about its audio track. */
function addVideo(label: string, hasAudio: boolean) {
  const sourceId = store.addSource({
    sessionId,
    deviceId: store.addDevice({ sessionId, label }).id,
    sourceKind: "video",
    fileName: `${label}.MP4`,
    originalPath: `/raw/${label}.MP4`,
    sizeBytes: 1,
    sha256: createHash("sha256").update(label).digest("hex"),
    durationMs: 10 * MINUTE_DURATION_MS,
    metadata: { media: { hasAudio, hasVideo: true } },
  }).id;
  store.addEvidence({
    sourceId,
    evidenceKind: "manual",
    clock: "reference",
    plainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 10, 0),
    uncertaintyMs: 1000,
    detail: "Von Hand",
  });
}

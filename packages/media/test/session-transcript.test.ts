/**
 * Order of the lines in the session transcript (`packages/media/src/session-transcript.ts`), with a project in
 * memory and without media files.
 */
import { ProjectStore } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { createSessionTranscript } from "../src/session-transcript.ts";

const fakeSha256 = (seedNumber: number) => seedNumber.toString(16).padStart(64, "0");
const getPlainDateTimeMsAt = (hours: number, minutes: number, seconds = 0) =>
  Date.UTC(2026, 8, 14, hours, minutes, seconds);

describe("Session transcript by episodes", () => {
  it("orders lines at the same position (interval card) by time of day, not by kind (issue #153)", () => {
    // Given: a diary entry at 10:05 and a photo at 10:10, both before the first recording at 10:15
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
    const device = store.addDevice({ sessionId, label: "Rekorder" });
    const base = { sessionId, deviceId: device.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
    const audio = store.addSource({
      ...base,
      kind: "audio",
      fileName: "REC.m4a",
      sha256: fakeSha256(1),
      durationMs: 600_000,
    });
    const photo = store.addSource({
      ...base,
      kind: "photo",
      fileName: "IMG.jpg",
      sha256: fakeSha256(2),
      durationMs: null,
    });
    const page = store.addSource({
      ...base,
      kind: "diary",
      fileName: "S01.jpg",
      sha256: fakeSha256(3),
      durationMs: null,
    });
    const evidence = { kind: "metadata" as const, clock: "device" as const, uncertaintyMs: 1000, detail: "Metadaten" };
    store.addEvidence({ ...evidence, sourceId: audio.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 15) });
    store.addEvidence({ ...evidence, sourceId: photo.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 10) });
    // Noted before the photo: both fall on the interval card before the first recording.
    store.addDiaryEntry({
      sessionId,
      regions: [{ sourceId: page.id, page: 0, x: 0, y: 0, width: 1, height: 1 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 5),
      mode: "short",
      shortText: "Ankunft",
    });
    // When: the session transcript is built by episodes
    const transcript = createSessionTranscript(store, sessionId, { mode: "episodes" });
    // Then: both are on the interval card, the earlier entry first
    const kinds = transcript.entries.filter((entry) => entry.montageMs === 0).map((entry) => entry.kind);
    expect(kinds[0]).toBe("card");
    expect(kinds.indexOf("diary")).toBeLessThan(kinds.indexOf("photo"));
    store.close();
  });
});

describe("Tail after the last event", () => {
  it("lets the montage video end at the earliest one minute after the last photo", () => {
    // Given: a recording 10:15–10:25 and a photo at 10:24:50, ten seconds before its end
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
    const device = store.addDevice({ sessionId, label: "Rekorder" });
    const base = { sessionId, deviceId: device.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
    const audio = store.addSource({
      ...base,
      kind: "audio",
      fileName: "REC.m4a",
      sha256: fakeSha256(1),
      durationMs: 600_000,
    });
    const photo = store.addSource({
      ...base,
      kind: "photo",
      fileName: "IMG.jpg",
      sha256: fakeSha256(2),
      durationMs: null,
    });
    const evidence = { kind: "metadata" as const, clock: "device" as const, uncertaintyMs: 1000, detail: "Metadaten" };
    store.addEvidence({ ...evidence, sourceId: audio.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 15) });
    store.addEvidence({ ...evidence, sourceId: photo.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 24, 50) });
    // When: the session transcript is built in real time
    const transcript = createSessionTranscript(store, sessionId);
    // Then: the photo is at 9:50 in the video, and the video runs until 10:50 instead of 10:00
    expect(transcript.entries.find((entry) => entry.kind === "photo")?.montageMs).toBe(590_000);
    expect(transcript.plan.durationMs).toBe(650_000);
    // And: the tail gets no line of its own in the session transcript
    expect(transcript.entries.filter((entry) => entry.kind === "card")).toEqual([]);
    store.close();
  });
});

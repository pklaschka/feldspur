/**
 * Order of the lines in the session transcript (`packages/media/src/session-transcript/session-transcript.ts`), with a project in
 * memory and without media files.
 */
import { ProjectStore, type MontageMode } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { formatPhotoStack } from "../../src/session-transcript/image-description.ts";
import {
  createSessionTranscript,
  getSessionTranscriptOptions,
} from "../../src/session-transcript/session-transcript.ts";

describe("How the montage of a session is made", () => {
  it.each`
    episodes | askedMontageMode | montageMode   | reason
    ${true}  | ${"episodes"}    | ${"episodes"} | ${"a session with episodes is cut as asked"}
    ${true}  | ${"realtime"}    | ${"realtime"} | ${"a session with episodes is cut as asked"}
    ${true}  | ${undefined}     | ${"realtime"} | ${"real time unless asked otherwise"}
    ${false} | ${"episodes"}    | ${"realtime"} | ${"without episodes there is nothing to skip"}
  `("episodes $episodes, asked for $askedMontageMode: $montageMode ($reason)", (row) => {
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14", episodes: row.episodes }).id;
    expect(getSessionTranscriptOptions(store, sessionId, row.askedMontageMode)).toEqual({
      montageMode: row.montageMode,
      episodes: row.episodes,
    });
    store.close();
  });
});

describe("Session transcript by episodes", () => {
  it("orders lines at the same position (interval card) by time of day, not by kind (issue #153)", () => {
    // Given: a diary entry at 10:05 and a photo at 10:10, both before the first recording at 10:15
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
    const device = store.addDevice({ sessionId, label: "Rekorder" });
    const base = { sessionId, deviceId: device.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
    const audio = store.addSource({
      ...base,
      sourceKind: "audio",
      fileName: "REC.m4a",
      sha256: fakeSha256(1),
      durationMs: 600_000,
    });
    const photo = store.addSource({
      ...base,
      sourceKind: "photo",
      fileName: "IMG.jpg",
      sha256: fakeSha256(2),
      durationMs: null,
    });
    const page = store.addSource({
      ...base,
      sourceKind: "diary",
      fileName: "S01.jpg",
      sha256: fakeSha256(3),
      durationMs: null,
    });
    const evidence = {
      evidenceKind: "metadata" as const,
      clock: "device" as const,
      uncertaintyMs: 1000,
      detail: "Metadaten",
    };
    store.addEvidence({ ...evidence, sourceId: audio.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 15) });
    store.addEvidence({ ...evidence, sourceId: photo.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 10) });
    // Noted before the photo: both fall on the interval card before the first recording.
    store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: page.id, scanPageIndex: 0, x: 0, y: 0, width: 1, height: 1 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 5),
      diaryEntryMode: "short",
      shortText: "Ankunft",
    });
    // When: the session transcript is built by episodes
    const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "episodes" });
    // Then: both are on the interval card, the earlier entry first
    const kinds = sessionTranscript.entries.filter((entry) => entry.montageMs === 0).map((entry) => entry.kind);
    expect(kinds[0]).toBe("card");
    expect(kinds.indexOf("diary")).toBeLessThan(kinds.indexOf("photo"));
    store.close();
  });
});

describe("Session whose recordings count as pauses throughout", () => {
  /** A recording 10:15–10:25 whose even sound the analysis takes for silence, in a session that forms episodes. */
  const createEvenRecording = () => {
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Lüftung", date: "2026-09-14", episodes: true }).id;
    const device = store.addDevice({ sessionId, label: "Rekorder" });
    const audio = store.addSource({
      sessionId,
      deviceId: device.id,
      sourceKind: "audio",
      fileName: "REC.m4a",
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
      sha256: fakeSha256(1),
      durationMs: 600_000,
    });
    store.addEvidence({
      sourceId: audio.id,
      evidenceKind: "metadata",
      clock: "device",
      uncertaintyMs: 1000,
      detail: "Metadaten",
      plainDateTimeMs: getPlainDateTimeMsAt(10, 15),
    });
    const saveIdle = (endMediaMs: number) =>
      store.saveAudioAnalysis({
        sourceId: audio.id,
        envelope: new Uint8Array(),
        envelopeRate: 10,
        noiseFloorDb: -40,
        idle: [{ startMediaMs: 0, endMediaMs }],
        loudInIdle: [],
        version: 1,
        analyzedAt: "2026-09-15T10:00:00.000Z",
      });
    saveIdle(600_000);
    const getTranscript = () =>
      createSessionTranscript(store, sessionId, getSessionTranscriptOptions(store, sessionId, "episodes"));
    return { store, audio, saveIdle, getTranscript };
  };

  it("runs in real time instead of being empty", () => {
    // Given
    const { store, getTranscript } = createEvenRecording();
    // When: asked for a cut by episodes
    const sessionTranscript = getTranscript();
    // Then: the whole recording with its padding, in real time and without an episode line
    expect(sessionTranscript.plan.montageMode).toBe("realtime");
    expect(sessionTranscript.header.montageModeLabel).toBe("Echtzeit");
    expect(sessionTranscript.plan.durationMs).toBeGreaterThanOrEqual(600_000);
    expect(sessionTranscript.episodes).toBe(false);
    expect(sessionTranscript.entries.map((entry) => entry.kind)).toEqual(["start", "end"]);
    store.close();
  });

  it("is cut by episodes as soon as something can be heard", () => {
    // Given: only the first half counts as a pause
    const { store, saveIdle, getTranscript } = createEvenRecording();
    saveIdle(300_000);
    // Then
    expect(getTranscript()).toMatchObject({ episodes: true, plan: { montageMode: "episodes" } });
    store.close();
  });

  it("leaves out what was cut out by hand", () => {
    // Given: the whole recording is cut out
    const { store, audio, getTranscript } = createEvenRecording();
    store.addEpisodeEdit({ sourceId: audio.id, fromMediaMs: 0, toMediaMs: 600_000, mode: "exclude" });
    // Then: nothing is left to export
    expect(getTranscript().plan.durationMs).toBe(0);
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
      sourceKind: "audio",
      fileName: "REC.m4a",
      sha256: fakeSha256(1),
      durationMs: 600_000,
    });
    const photo = store.addSource({
      ...base,
      sourceKind: "photo",
      fileName: "IMG.jpg",
      sha256: fakeSha256(2),
      durationMs: null,
    });
    const evidence = {
      evidenceKind: "metadata" as const,
      clock: "device" as const,
      uncertaintyMs: 1000,
      detail: "Metadaten",
    };
    store.addEvidence({ ...evidence, sourceId: audio.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 15) });
    store.addEvidence({ ...evidence, sourceId: photo.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 24, 50) });
    // When: the session transcript is built in real time
    const sessionTranscript = createSessionTranscript(store, sessionId);
    // Then: the photo is at 9:50 in the video, and the video runs until 10:50 instead of 10:00
    expect(sessionTranscript.entries.find((entry) => entry.kind === "photo")?.montageMs).toBe(590_000);
    expect(sessionTranscript.plan.durationMs).toBe(650_000);
    // And: the tail gets no line of its own in the session transcript
    expect(sessionTranscript.entries.filter((entry) => entry.kind === "card")).toEqual([]);
    store.close();
  });
});

describe("Anchors in the session transcript", () => {
  it.each`
    kind                   | matchingSharpSoundCount
    ${"sharp-sound"}       | ${3}
    ${"audio-correlation"} | ${null}
    ${"manual"}            | ${null}
  `("have no line of their own (kind $kind)", ({ kind, matchingSharpSoundCount }) => {
    // Given: a recorder and a camera whose clock an anchor syncs
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
    const [audio, video] = (["audio", "video"] as const).map((sourceKind, index) => {
      const device = store.addDevice({ sessionId, label: sourceKind, isReference: sourceKind === "audio" });
      const source = store.addSource({
        sessionId,
        deviceId: device.id,
        sourceKind,
        fileName: `REC.${sourceKind}`,
        originalPath: "/x",
        sizeBytes: 1,
        metadata: {},
        sha256: fakeSha256(index + 1),
        durationMs: 600_000,
      });
      store.addEvidence({
        sourceId: source.id,
        evidenceKind: "metadata",
        clock: "device",
        uncertaintyMs: 1000,
        detail: "Metadaten",
        plainDateTimeMs: getPlainDateTimeMsAt(10, 15),
      });
      return source;
    });
    store.addAnchor({
      sessionId,
      kind,
      a: { sourceId: audio!.id, atMediaMs: 60_000 },
      b: { sourceId: video!.id, atMediaMs: 30_000 },
      matchingSharpSoundCount,
    });

    // When
    const { entries, resolvedTimeline } = createSessionTranscript(store, sessionId);

    // Then: the anchor places the video half a minute after the recorder, and only the recordings have lines
    expect(resolvedTimeline.placements.get(video!.id)?.startPlainDateTimeMs).toBe(
      getPlainDateTimeMsAt(10, 15) + 30_000,
    );
    expect(entries.map((entry) => entry.kind)).toEqual(["start", "start", "end"]);
    store.close();
  });
});

describe("Photos in the session transcript", () => {
  it("lists the description below the photo's line and as its alternative text, without a new montage", () => {
    // Given: a recording 10:15–10:25 and a photo at 10:20
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
    const device = store.addDevice({ sessionId, label: "Rekorder" });
    const base = { sessionId, deviceId: device.id, originalPath: "/x", sizeBytes: 1, metadata: {} };
    const audio = store.addSource({
      ...base,
      sourceKind: "audio",
      fileName: "REC.m4a",
      sha256: fakeSha256(1),
      durationMs: 600_000,
    });
    const photo = store.addSource({
      ...base,
      sourceKind: "photo",
      fileName: "IMG.jpg",
      sha256: fakeSha256(2),
      durationMs: null,
    });
    const evidence = {
      evidenceKind: "metadata" as const,
      clock: "device" as const,
      uncertaintyMs: 1000,
      detail: "Metadaten",
    };
    store.addEvidence({ ...evidence, sourceId: audio.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 15) });
    store.addEvidence({ ...evidence, sourceId: photo.id, plainDateTimeMs: getPlainDateTimeMsAt(10, 20) });
    const getPhotoEntry = () => createSessionTranscript(store, sessionId).entries.find(({ kind }) => kind === "photo")!;
    const undescribedEntry = getPhotoEntry();
    const undescribedMontageId = createSessionTranscript(store, sessionId).header.montageId;
    expect(undescribedEntry.body).not.toContain("Bildbeschreibung");
    expect(undescribedEntry.images).toEqual([{ sourceId: photo.id }]);
    // When: the photo is described
    store.updateSource(photo.id, { imageDescription: "Zwei Kisten vor dem Stand" });
    // Then: the description is on a line of its own below the old one and belongs to the image
    expect(getPhotoEntry().body).toBe(`${undescribedEntry.body}\nBildbeschreibung: Zwei Kisten vor dem Stand`);
    expect(getPhotoEntry().images).toEqual([{ sourceId: photo.id, imageDescription: "Zwei Kisten vor dem Stand" }]);
    // And: the identifier names the same montage with another text
    const montageId = createSessionTranscript(store, sessionId).header.montageId;
    expect(montageId).not.toBe(undescribedMontageId);
    expect(montageId.split("-").slice(0, 3)).toEqual(undescribedMontageId.split("-").slice(0, 3));
    // When: a second photo of the same goes below it
    const furtherPhoto = store.addSource({
      ...base,
      sourceKind: "photo",
      fileName: "IMG_2.jpg",
      sha256: fakeSha256(3),
      durationMs: null,
    });
    store.updateSource(furtherPhoto.id, { mainImageId: photo.id });
    // Then: the one entry shows both, the photo on top first
    expect(createSessionTranscript(store, sessionId).entries.filter(({ kind }) => kind === "photo")).toHaveLength(1);
    expect(getPhotoEntry().images).toEqual([
      { sourceId: photo.id, imageDescription: "Zwei Kisten vor dem Stand" },
      { sourceId: furtherPhoto.id },
    ]);
    store.close();
  });
});

describe("formatPhotoStack", () => {
  it("names the photos below the one on top, and says nothing for a single photo", () => {
    const furtherPhotos = [
      { label: "F-003", fileName: "IMG_3.jpg" },
      { label: "F-004", fileName: "IMG_4.jpg" },
    ];
    expect(formatPhotoStack(furtherPhotos)).toBe("Stapel aus 3 Fotos, weitere: F-003 IMG_3.jpg, F-004 IMG_4.jpg");
    expect(formatPhotoStack([])).toBe("");
  });
});

describe("Diary entries in the session transcript", () => {
  it("lists margin notes below their entry, names the diary page by its label, and an entry without a scan by none", () => {
    // Given: a diary scan labelled “A1” with an entry at 10:05 and its margin note, and an entry without a scan
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
    const device = store.addDevice({ sessionId, label: "Tagebuch" });
    const page = store.addSource({
      sessionId,
      deviceId: device.id,
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
      sourceKind: "diary",
      fileName: "S01.jpg",
      sha256: fakeSha256(1),
      durationMs: null,
    });
    store.updateScanPage(page.id, 0, { ownDiaryPageLabel: "A1", isScanSpread: false });
    const entry = store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: page.id, scanPageIndex: 0, x: 0, y: 0, width: 0.7, height: 0.3 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 5),
      diaryEntryMode: "short",
      shortText: "Ankunft",
    });
    store.addDiaryEntry({
      sessionId,
      frames: [{ sourceId: page.id, scanPageIndex: 0, x: 0.75, y: 0, width: 0.25, height: 0.2 }],
      notedAtPlainDateTimeMs: null,
      diaryEntryMode: "short",
      shortText: "Regen",
      marginNoteOfDiaryEntryId: entry.id,
    });
    store.addDiaryEntry({
      sessionId,
      frames: [],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 30),
      diaryEntryMode: "short",
      shortText: "Nachgetragen",
    });
    // When: the session transcript is built
    const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "realtime" });
    // Then: the margin note is below its entry with its frame, and is not a line of its own
    const diaryEntryLines = sessionTranscript.entries.filter((transcriptEntry) => transcriptEntry.kind === "diary");
    expect(diaryEntryLines.map((diaryEntryLine) => [diaryEntryLine.head, diaryEntryLine.body])).toEqual([
      ["Tagebuch T-01 · S. A1 (Tagebuch)", "Kurzform: Ankunft\nRandnotiz: Kurzform: Regen"],
      ["Tagebuch", "Kurzform: Nachgetragen"],
    ]);
    expect(diaryEntryLines[0]!.images.map((image) => image.diaryEntryFrame?.x)).toEqual([0, 0.75]);
    store.close();
  });

  it("lists margin notes and entries with the same noted-at time in reading order, not in the order they were made", () => {
    // Given: on one scan page an entry at the top, two entries noted at 10:20 made bottom first, and two margin
    // notes of the top entry made bottom first
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
    const device = store.addDevice({ sessionId, label: "Tagebuch" });
    const page = store.addSource({
      sessionId,
      deviceId: device.id,
      originalPath: "/x",
      sizeBytes: 1,
      metadata: {},
      sourceKind: "diary",
      fileName: "S01.jpg",
      sha256: fakeSha256(1),
      durationMs: null,
    });
    const addDiaryEntry = (shortText: string, top: number, notedAt: number | null, marginNoteOfDiaryEntryId?: string) =>
      store.addDiaryEntry({
        sessionId,
        frames: [{ sourceId: page.id, scanPageIndex: 0, x: 0, y: top, width: 0.6, height: 0.1 }],
        notedAtPlainDateTimeMs: notedAt,
        diaryEntryMode: "short",
        shortText,
        ...(marginNoteOfDiaryEntryId ? { marginNoteOfDiaryEntryId } : {}),
      });
    const top = addDiaryEntry("Oben", 0, getPlainDateTimeMsAt(10, 5));
    addDiaryEntry("Unten", 0.8, getPlainDateTimeMsAt(10, 20));
    addDiaryEntry("Mitte", 0.5, getPlainDateTimeMsAt(10, 20));
    addDiaryEntry("Zweite Randnotiz", 0.3, null, top.id);
    addDiaryEntry("Erste Randnotiz", 0.15, null, top.id);
    // When: the session transcript is built
    const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "realtime" });
    // Then: the margin notes and the entries noted at the same time are ordered from top to bottom, as the task lists
    // them
    const diaryEntryBodies = sessionTranscript.entries
      .filter((transcriptEntry) => transcriptEntry.kind === "diary")
      .map((diaryEntryLine) => diaryEntryLine.body);
    expect(diaryEntryBodies).toEqual([
      "Kurzform: Oben\nRandnotiz: Kurzform: Erste Randnotiz\nRandnotiz: Kurzform: Zweite Randnotiz",
      "Kurzform: Mitte",
      "Kurzform: Unten",
    ]);
    store.close();
  });
});

describe("The period a diary entry refers to", () => {
  /**
   * Its position in the montage of recordings 10:00–10:10 and 11:00–11:10, for one entry with the given noted-at time
   * and lookback.
   */
  function getReferredRange(
    montageMode: MontageMode,
    notedAt: [hours: number, minutes: number],
    lookbackMinutes: number,
  ) {
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
    const deviceId = store.addDevice({ sessionId, label: "Rekorder" }).id;
    for (const hours of [10, 11]) {
      const recording = store.addSource({
        sessionId,
        deviceId,
        sourceKind: "audio",
        originalPath: "/x",
        fileName: `REC${hours}.m4a`,
        sizeBytes: 1,
        sha256: fakeSha256(hours),
        durationMs: 600_000,
      });
      store.addEvidence({
        sourceId: recording.id,
        evidenceKind: "manual",
        clock: "reference",
        plainDateTimeMs: getPlainDateTimeMsAt(hours, 0),
        uncertaintyMs: 0,
        detail: "von Hand",
      });
    }
    store.addDiaryEntry({
      sessionId,
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(...notedAt),
      lookbackMs: lookbackMinutes * 60_000,
    });
    const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode });
    store.close();
    return sessionTranscript.entries.find((entry) => entry.kind === "diary")!.referredRangeMontageMs;
  }

  // With episodes the gap 10:10–11:00 is a card of three seconds: the second recording begins at 603 000 ms.
  it.each`
    montageMode   | notedAt     | lookbackMinutes | range                                 | what
    ${"realtime"} | ${[10, 8]}  | ${5}            | ${{ from: 180_000, to: 480_000 }}     | ${"inside a recording"}
    ${"realtime"} | ${[10, 8]}  | ${30}           | ${{ from: 0, to: 480_000 }}           | ${"from before the montage on, cut off"}
    ${"realtime"} | ${[11, 5]}  | ${30}           | ${{ from: 2_100_000, to: 3_900_000 }} | ${"across the gap in real time"}
    ${"episodes"} | ${[11, 5]}  | ${30}           | ${{ from: 600_000, to: 903_000 }}     | ${"from inside a skipped gap on: from its card"}
    ${"episodes"} | ${[10, 40]} | ${15}           | ${undefined}                          | ${"all inside a skipped gap: no length"}
    ${"realtime"} | ${[10, 8]}  | ${0}            | ${undefined}                          | ${"without a lookback: none"}
  `("$montageMode: $what", ({ montageMode, notedAt, lookbackMinutes, range }) => {
    expect(
      getReferredRange(montageMode as MontageMode, notedAt as [number, number], lookbackMinutes as number),
    ).toEqual(range);
  });
});

function fakeSha256(seedNumber: number) {
  return seedNumber.toString(16).padStart(64, "0");
}
function getPlainDateTimeMsAt(hours: number, minutes: number, seconds = 0) {
  return Date.UTC(2026, 8, 14, hours, minutes, seconds);
}

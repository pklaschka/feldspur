/**
 * The playhead of the montage player and what the montage plays at a position
 * (`rooms/preview/embeddedViewer/page/montagePlayheadController.ts`, `montageMoment.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import type { MontagePreview, MontagePreviewMedia, MontagePreviewShot } from "../../../../src/shared/api/index.ts";
import { MontagePlayheadController } from "../../../../src/renderer/rooms/preview/embeddedViewer/page/montagePlayheadController.ts";
import { getMontageMomentAt } from "../../../../src/renderer/rooms/preview/embeddedViewer/page/montageMoment.ts";

describe("playhead of the montage player", () => {
  it("stands at the start, paused, until it is started", () => {
    const montagePlayheadController = new MontagePlayheadController(60_000);
    montagePlayheadController.advanceTo(5000);
    expect(montagePlayheadController).toMatchObject({ positionMontageMs: 0, isPlaying: false, playbackRate: 1 });
  });

  it.each`
    playbackRate | passedMs | positionMontageMs
    ${1}         | ${2000}  | ${2000}
    ${1.5}       | ${2000}  | ${3000}
    ${0.75}      | ${2000}  | ${1500}
  `("at tempo $playbackRate, $passedMs ms later it stands at $positionMontageMs ms", (row) => {
    const montagePlayheadController = new MontagePlayheadController(60_000);
    montagePlayheadController.setPlaybackRate(row.playbackRate, 0);
    montagePlayheadController.start(1000);
    montagePlayheadController.advanceTo(1000 + row.passedMs);
    expect(montagePlayheadController.positionMontageMs).toBe(row.positionMontageMs);
  });

  it("counts what ran before a change of tempo at the old tempo", () => {
    const montagePlayheadController = new MontagePlayheadController(60_000);
    montagePlayheadController.start(0);
    // When: after a second the tempo doubles, and another second passes
    montagePlayheadController.setPlaybackRate(2, 1000);
    montagePlayheadController.advanceTo(2000);
    expect(montagePlayheadController.positionMontageMs).toBe(3000);
  });

  it("stops at the end of the montage", () => {
    const montagePlayheadController = new MontagePlayheadController(10_000);
    montagePlayheadController.seekTo(9000, 0);
    montagePlayheadController.start(0);
    montagePlayheadController.advanceTo(500);
    expect(montagePlayheadController.isPlaying).toBe(true);
    // When: the time passes the end
    montagePlayheadController.advanceTo(5000);
    // Then: it stands at the end, paused, and later calls change nothing
    expect(montagePlayheadController).toMatchObject({ positionMontageMs: 10_000, isPlaying: false });
    montagePlayheadController.advanceTo(9000);
    expect(montagePlayheadController.positionMontageMs).toBe(10_000);
  });

  it("stays where it was stopped, however much time passes", () => {
    const montagePlayheadController = new MontagePlayheadController(60_000);
    montagePlayheadController.start(0);
    montagePlayheadController.stop(4000);
    montagePlayheadController.advanceTo(50_000);
    expect(montagePlayheadController).toMatchObject({ positionMontageMs: 4000, isPlaying: false });
    // When: started again, then it runs on from there
    montagePlayheadController.start(60_000);
    montagePlayheadController.advanceTo(61_000);
    expect(montagePlayheadController.positionMontageMs).toBe(5000);
  });

  it.each`
    soughtMontageMs | positionMontageMs
    ${-500}         | ${0}
    ${30_000}       | ${30_000}
    ${90_000}       | ${60_000}
  `("a jump to $soughtMontageMs ms lands at $positionMontageMs ms", ({ soughtMontageMs, positionMontageMs }) => {
    const montagePlayheadController = new MontagePlayheadController(60_000);
    montagePlayheadController.seekTo(soughtMontageMs, 0);
    expect(montagePlayheadController.positionMontageMs).toBe(positionMontageMs);
  });

  it("runs on from where a jump lands while playing", () => {
    const montagePlayheadController = new MontagePlayheadController(60_000);
    montagePlayheadController.start(0);
    montagePlayheadController.advanceTo(1000);
    montagePlayheadController.seekTo(20_000, 1200);
    montagePlayheadController.advanceTo(1700);
    expect(montagePlayheadController).toMatchObject({ positionMontageMs: 20_500, isPlaying: true });
  });

  it("waits while it is held, counts as playing, and runs once it is let go", () => {
    const montagePlayheadController = new MontagePlayheadController(60_000);
    montagePlayheadController.start(0);
    montagePlayheadController.hold();
    montagePlayheadController.advanceTo(300);
    expect(montagePlayheadController).toMatchObject({ positionMontageMs: 0, isPlaying: true, isHeld: true });
    // When: let go at 400 ms
    montagePlayheadController.letGo(400);
    montagePlayheadController.advanceTo(1400);
    expect(montagePlayheadController).toMatchObject({ positionMontageMs: 1000, isHeld: false });
  });

  it("is not held any more after it was stopped while waiting", () => {
    const montagePlayheadController = new MontagePlayheadController(60_000);
    montagePlayheadController.start(0);
    montagePlayheadController.hold();
    montagePlayheadController.stop(200);
    expect(montagePlayheadController).toMatchObject({ positionMontageMs: 0, isPlaying: false, isHeld: false });
  });
});

const RECORDER = createMontagePreviewMedia("a1", "audio", 0);
/**
 * Ten seconds of the recorder alone, then twenty with the tripod camera (which sounds too), a card of three seconds,
 * then five videos at once with five more audio sources.
 */
const MONTAGE_PREVIEW: MontagePreview = {
  durationMs: 43_000,
  format: { height: 720, fps: 25, quality: "balanced" },
  header: { title: "Test", montageId: "FS-AAAA-BBBB", montageModeLabel: "Echtzeit", timeZone: "Europe/Berlin" },
  isDateUnknown: false,
  shots: [
    createShot(0, 10_000, { audios: [RECORDER] }),
    createShot(10_000, 30_000, {
      kind: "episode",
      videos: [createMontagePreviewMedia("v1", "video", 500)],
      audios: [{ ...RECORDER, fromMediaMs: 10_000 }, createMontagePreviewMedia("v1", "video", 500)],
    }),
    createShot(30_000, 33_000, { kind: "card" }),
    createShot(33_000, 43_000, {
      videos: ["v1", "v2", "v3", "v4", "v5"].map((sourceId) => createMontagePreviewMedia(sourceId, "video", 0)),
      audios: ["a1", "a2", "a3", "a4", "a5", "v1"].map((sourceId) =>
        createMontagePreviewMedia(sourceId, "audio", 1000),
      ),
    }),
  ],
};

describe("what the montage plays at a position", () => {
  it.each`
    montageMs | shotIndex | videos                                              | sounds
    ${-100}   | ${0}      | ${[]}                                               | ${["a1@0"]}
    ${0}      | ${0}      | ${[]}                                               | ${["a1@0"]}
    ${9999}   | ${0}      | ${[]}                                               | ${["a1@9999"]}
    ${10_000} | ${1}      | ${["v1@500"]}                                       | ${["a1@10000"]}
    ${25_000} | ${1}      | ${["v1@15500"]}                                     | ${["a1@25000"]}
    ${31_000} | ${2}      | ${[]}                                               | ${[]}
    ${99_000} | ${3}      | ${["v1@66000", "v2@66000", "v3@66000", "v4@66000"]} | ${["a1@67000", "a2@67000", "a3@67000", "a4@67000", "a5@67000"]}
  `("at $montageMs ms: shot $shotIndex, videos $videos, sounds $sounds", ({ montageMs, shotIndex, videos, sounds }) => {
    const montageMoment = getMontageMomentAt(MONTAGE_PREVIEW, montageMs);
    const format = (originals: typeof montageMoment.videos) =>
      originals.map((original) => `${original.sourceId}@${original.atMediaMs}`);
    expect(montageMoment.shotIndex).toBe(shotIndex);
    expect(format(montageMoment.videos)).toEqual(videos);
    expect(format(montageMoment.sounds)).toEqual(sounds);
  });

  it("names the file of each original, for the note when it cannot play", () => {
    expect(getMontageMomentAt(MONTAGE_PREVIEW, 12_000).videos[0]!.fileName).toBe("v1.mp4");
  });

  it("plays nothing in a montage without shots", () => {
    const emptyMontagePreview = { ...MONTAGE_PREVIEW, durationMs: 0, shots: [] };
    expect(getMontageMomentAt(emptyMontagePreview, 0)).toEqual({ shotIndex: -1, videos: [], sounds: [] });
  });
});

function createMontagePreviewMedia(
  sourceId: string,
  kind: MontagePreviewMedia["sourceKind"],
  fromMediaMs: number,
): MontagePreviewMedia {
  return {
    sourceId,
    fromMediaMs,
    label: sourceId.toUpperCase(),
    fileName: `${sourceId}.${kind === "video" ? "mp4" : "wav"}`,
    sourceKind: kind,
  };
}
function createShot(fromMontageMs: number, toMontageMs: number, shot: Partial<MontagePreviewShot>): MontagePreviewShot {
  return {
    fromMontageMs,
    toMontageMs,
    kind: "gap",
    startPlainDateTimeMs: Date.UTC(2026, 8, 14, 10) + fromMontageMs,
    title: "",
    body: "",
    videos: [],
    audios: [],
    ...shot,
  };
}

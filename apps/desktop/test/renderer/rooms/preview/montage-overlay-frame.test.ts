/**
 * What the montage shows (`apps/desktop/src/renderer/montage`): which shot runs at a position, which recordings the
 * montage plays, and the time and origins the overlay names at a position.
 */
import { describe, expect, it } from "vite-plus/test";
import type { MontagePreviewMedia, MontagePreviewShot } from "../../../../src/shared/api/index.ts";
import {
  findShotIndexAt,
  getMontagePreviewMediaBySourceId,
} from "../../../../src/renderer/model/playback/montageShots.ts";
import { getOverlayFrameAt } from "../../../../src/renderer/rooms/preview/model/overlayFrameAt.ts";

const CARD = createShot({ fromMontageMs: 0, toMontageMs: 3000, kind: "card", startPlainDateTimeMs: 1_000_000 });
const EPISODE = createShot({ fromMontageMs: 3000, toMontageMs: 63_000 });

describe("the shot at a position of the montage", () => {
  it.each`
    montageMs | shotIndex | position
    ${-10}    | ${0}      | ${"before the start"}
    ${0}      | ${0}      | ${"start of the card"}
    ${2999}   | ${0}      | ${"end of the card"}
    ${3000}   | ${1}      | ${"start of the episode"}
    ${70_000} | ${1}      | ${"after the end: the last shot"}
  `("at $montageMs ms is shot $shotIndex ($position)", ({ montageMs, shotIndex }) => {
    expect(findShotIndexAt([CARD, EPISODE], montageMs)).toBe(shotIndex);
  });

  it("is none in an empty montage", () => {
    expect(findShotIndexAt([], 0)).toBe(-1);
  });
});

describe("the recordings a montage plays", () => {
  const createMedia = (sourceId: string, fromMediaMs: number): MontagePreviewMedia => ({
    sourceId,
    fromMediaMs,
    label: sourceId,
    fileName: `${sourceId}.mp4`,
    sourceKind: "video",
  });

  it("come once each, in the order they appear, as in the first shot they run in", () => {
    const shots = [
      createShot({ fromMontageMs: 0, toMontageMs: 1000, videos: [createMedia("v1", 0)] }),
      createShot({
        fromMontageMs: 1000,
        toMontageMs: 2000,
        videos: [createMedia("v1", 1000)],
        audios: [createMedia("a1", 500)],
      }),
    ];
    expect([...getMontagePreviewMediaBySourceId({ shots })]).toEqual([
      ["v1", createMedia("v1", 0)],
      ["a1", createMedia("a1", 500)],
    ]);
  });
});

describe("the overlay at a position of the montage", () => {
  it.each`
    shot       | montageMs        | plainDateTimeMs | behaviour
    ${CARD}    | ${2500}          | ${1_000_000}    | ${"stands still in a card"}
    ${EPISODE} | ${3000 + 12_400} | ${2_012_000}    | ${"runs along in an episode, by whole seconds"}
    ${EPISODE} | ${1000}          | ${2_000_000}    | ${"does not run before the start of its shot"}
  `("the time of day $behaviour", ({ shot, montageMs, plainDateTimeMs }) => {
    expect(getOverlayFrameAt(shot, montageMs).plainDateTimeMs).toBe(plainDateTimeMs);
  });

  it("names for each file the position in the original and lists sound without a picture apart", () => {
    // Given: an episode from 10 s on with the video of a camera and the sound of a recorder
    const camera = { sourceId: "camera", fromMediaMs: 5000, label: "V-01 Kamera", fileName: "C0001.MP4" };
    const recorder = { sourceId: "recorder", fromMediaMs: 65_000, label: "A-01 Rekorder", fileName: "ZOOM0001.WAV" };
    const shot = createShot({
      fromMontageMs: 10_000,
      toMontageMs: 70_000,
      videos: [{ ...camera, sourceKind: "video" }],
      audios: [
        { ...recorder, sourceKind: "audio" },
        { ...camera, sourceKind: "video" },
      ],
    });

    // When: the montage is 7.4 s into the episode
    const overlayFrame = getOverlayFrameAt(shot, 10_000 + 7400);

    // Then: the video fills a cell, the recorder is sound without a picture
    expect(overlayFrame.tiles).toEqual([{ label: "V-01 Kamera", fileName: "C0001.MP4", atMediaMs: 12_000 }]);
    expect(overlayFrame.sounds).toEqual([{ label: "A-01 Rekorder", fileName: "ZOOM0001.WAV", atMediaMs: 72_000 }]);
    expect(overlayFrame.montageMs).toBe(17_000);
  });
});

function createShot(
  shot: Partial<MontagePreviewShot> & Pick<MontagePreviewShot, "fromMontageMs" | "toMontageMs">,
): MontagePreviewShot {
  return {
    kind: "episode",
    startPlainDateTimeMs: 2_000_000,
    title: "",
    body: "",
    videos: [],
    audios: [],
    ...shot,
  };
}

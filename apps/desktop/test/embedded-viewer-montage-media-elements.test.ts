// @vitest-environment happy-dom
/**
 * The originals as media elements (`rooms/preview/embeddedViewer/page/montageMediaElements.ts`): when a running
 * montage starts an original, and when it leaves one alone. The DOM stand-in plays nothing; `paused`, `ended` and
 * `play` are set by hand.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import {
  MontageMediaElements,
  type MontagePlaybackState,
} from "../src/renderer/rooms/preview/embeddedViewer/page/montageMediaElements.ts";
import type { MontageMoment } from "../src/renderer/rooms/preview/embeddedViewer/page/montageMoment.ts";

const RUNNING: MontagePlaybackState = {
  isPlaying: true,
  playbackRate: 1,
  volume: 1,
  isMuted: false,
  audibleAudioTrackIndexes: null,
};

describe("the originals of a running montage", () => {
  it.each`
    hasEnded | playCount | case
    ${false} | ${1}      | ${"starts an original that stands still"}
    ${true}  | ${0}      | ${"leaves an original alone that is shorter than its shot and has come to its end"}
  `("$case", ({ hasEnded, playCount }) => {
    // Given: one recording, standing still at the position the montage asks for
    const stageElement = document.createElement("div");
    const montageMediaElements = new MontageMediaElements(
      stageElement,
      {
        mediaAddressBySourceId: { recording: "about:blank" },
        appliedVolumeBySourceId: {},
        missingSourceIds: new Set(),
        audioTrackIndexBySourceId: {},
      },
      () => {},
    );
    const montageMoment: MontageMoment = {
      shotIndex: 0,
      videos: [],
      sounds: [{ sourceId: "recording", fileName: "ZOOM0001.WAV", atMediaMs: 5000 }],
    };
    montageMediaElements.playMoment(montageMoment, [], { ...RUNNING, isPlaying: false });
    const audioElement = stageElement.querySelector("audio")!;
    const play = vi.fn(() => Promise.resolve());
    Object.defineProperties(audioElement, {
      paused: { value: true },
      ended: { value: hasEnded as boolean },
      play: { value: play },
    });
    // When: the montage runs
    montageMediaElements.playMoment(montageMoment, [], RUNNING);
    expect(play).toHaveBeenCalledTimes(playCount as number);
  });
});

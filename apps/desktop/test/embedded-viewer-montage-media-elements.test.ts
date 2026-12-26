// @vitest-environment happy-dom
/**
 * The originals as media elements (`rooms/preview/embeddedViewer/page/montageMediaElements.ts`): when a running
 * montage starts an original, when it leaves one alone, and how it keeps it at the playhead. The DOM stand-in plays
 * nothing; `paused`, `ended`, `seeking` and `play` are set by hand.
 */
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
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
  audibleAudioTrackIndices: null,
};

afterEach(() => vi.restoreAllMocks());

describe("the originals of a running montage", () => {
  it.each`
    hasEnded | playCount | case
    ${false} | ${1}      | ${"starts an original that stands still"}
    ${true}  | ${0}      | ${"leaves an original alone that is shorter than its shot and has come to its end"}
  `("$case", ({ hasEnded, playCount }) => {
    const { montageMediaElements, audioElement, play } = createPausedRecording();
    Object.defineProperty(audioElement, "ended", { value: hasEnded as boolean });
    montageMediaElements.playMoment(createMontageMoment(5000), [], RUNNING);
    expect(play).toHaveBeenCalledTimes(playCount as number);
  });

  it.each`
    isPlaying | playbackRate | wantedMs | currentSeconds | case
    ${true}   | ${1}         | ${5200}  | ${5}           | ${"lets a small drift be while playing"}
    ${true}   | ${1}         | ${6000}  | ${6}           | ${"sets an original that fell behind"}
    ${true}   | ${4}         | ${6000}  | ${5}           | ${"allows more drift at a higher speed"}
    ${false}  | ${1}         | ${5200}  | ${5.2}         | ${"sets it exactly while paused"}
  `("$case", ({ isPlaying, playbackRate, wantedMs, currentSeconds }) => {
    const { montageMediaElements, audioElement } = createPausedRecording();
    montageMediaElements.playMoment(createMontageMoment(wantedMs as number), [], {
      ...RUNNING,
      isPlaying: isPlaying as boolean,
      playbackRate: playbackRate as number,
    });
    expect(audioElement.currentTime).toBeCloseTo(currentSeconds as number, 3);
  });

  it("lets a jump under way finish while playing, and jumps at once while paused", () => {
    const { montageMediaElements, audioElement } = createPausedRecording();
    Object.defineProperty(audioElement, "seeking", { value: true });
    montageMediaElements.playMoment(createMontageMoment(8000), [], RUNNING);
    expect(audioElement.currentTime).toBe(5);
    montageMediaElements.playMoment(createMontageMoment(8000), [], { ...RUNNING, isPlaying: false });
    expect(audioElement.currentTime).toBe(8);
  });

  it.each`
    seekDurationMs | currentSeconds | case
    ${500}         | ${9}           | ${"aims ahead by as long as the last jump took, times the speed"}
    ${30_000}      | ${12}          | ${"aims at most two seconds ahead, times the speed"}
  `("$case", ({ seekDurationMs, currentSeconds }) => {
    // Given: a jump in this original that took a while
    const { montageMediaElements, audioElement } = createPausedRecording();
    const now = vi.spyOn(performance, "now").mockReturnValue(1000);
    audioElement.dispatchEvent(new Event("seeking"));
    now.mockReturnValue(1000 + (seekDurationMs as number));
    audioElement.dispatchEvent(new Event("seeked"));
    // When: it is behind again at double speed
    montageMediaElements.playMoment(createMontageMoment(8000), [], { ...RUNNING, playbackRate: 2 });
    expect(audioElement.currentTime).toBeCloseTo(currentSeconds as number, 3);
  });

  it("keeps the media element while the original runs on into the next shot, and halts it where it ends", () => {
    const { stageElement, montageMediaElements, audioElement } = createPausedRecording();
    const pause = vi.spyOn(audioElement, "pause");
    Object.defineProperty(audioElement, "paused", { value: false });
    montageMediaElements.playMoment(createMontageMoment(5100, 1), [], RUNNING);
    expect([...stageElement.querySelectorAll("audio")]).toEqual([audioElement]);
    expect(pause).not.toHaveBeenCalled();
    montageMediaElements.playMoment({ shotIndex: 2, videos: [], sounds: [] }, [], RUNNING);
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it.each`
    isMuted  | audibleAudioTrackIndices | muted    | case
    ${false} | ${null}                  | ${false} | ${"lets it be heard in the mix"}
    ${false} | ${new Set([1])}          | ${false} | ${"lets it be heard when its device track is listened to alone"}
    ${false} | ${new Set([2])}          | ${true}  | ${"mutes it when another device track is listened to alone"}
    ${true}  | ${null}                  | ${true}  | ${"mutes it with the sound off"}
  `("$case", ({ isMuted, audibleAudioTrackIndices, muted }) => {
    const { montageMediaElements, audioElement } = createPausedRecording();
    montageMediaElements.playMoment(createMontageMoment(5000), [], {
      ...RUNNING,
      isMuted: isMuted as boolean,
      audibleAudioTrackIndices: audibleAudioTrackIndices as ReadonlySet<number> | null,
    });
    expect(audioElement.muted).toBe(muted);
  });

  it("gives back what is loaded when the page goes away", () => {
    const { montageMediaElements, audioElement } = createPausedRecording();
    montageMediaElements.release();
    expect(audioElement.hasAttribute("src")).toBe(false);
  });
});

/** The recording's media element at 5 s, with the montage paused there. */
function createPausedRecording() {
  const stageElement = document.createElement("div");
  const montageMediaElements = new MontageMediaElements(
    stageElement,
    {
      mediaAddressBySourceId: { recording: "about:blank" },
      appliedVolumeBySourceId: {},
      missingOriginalSourceIds: new Set(),
      audioTrackIndexBySourceId: { recording: 1 },
    },
    () => {},
  );
  montageMediaElements.playMoment(createMontageMoment(5000), [], { ...RUNNING, isPlaying: false });
  const audioElement = stageElement.querySelector("audio")!;
  const play = vi.fn(() => Promise.resolve());
  Object.defineProperties(audioElement, {
    paused: { value: true, configurable: true },
    ended: { value: false, configurable: true },
    seeking: { value: false, configurable: true },
    play: { value: play },
  });
  return { stageElement, montageMediaElements, audioElement, play };
}

/** The montage at a moment at which one recording runs, `atMediaMs` into it. */
function createMontageMoment(atMediaMs: number, shotIndex = 0): MontageMoment {
  return {
    shotIndex,
    videos: [],
    sounds: [{ sourceId: "recording", fileName: "ZOOM0001.WAV", atMediaMs }],
  };
}

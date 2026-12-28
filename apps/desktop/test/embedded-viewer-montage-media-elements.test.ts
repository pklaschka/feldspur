// @vitest-environment happy-dom
/**
 * The originals as media elements (`rooms/preview/embeddedViewer/page/montageMediaElements.ts`): when a running
 * montage starts an original, when it leaves one alone, and how it keeps it at the playhead. The DOM stand-in plays
 * nothing; `paused`, `ended`, `seeking`, `readyState` and `play` are set by hand.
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

const PAUSED: MontagePlaybackState = { ...RUNNING, isPlaying: false };

/** `HTMLMediaElement.HAVE_ENOUGH_DATA`, written out because happy-dom has no such constants. */
const HAVE_ENOUGH_DATA = 4;

afterEach(() => vi.restoreAllMocks());

describe("the originals of a running montage", () => {
  it.each`
    hasEnded | playCount | case
    ${false} | ${1}      | ${"starts an original that stands still"}
    ${true}  | ${0}      | ${"leaves an original alone that is shorter than its shot and has come to its end"}
  `("$case", ({ hasEnded, playCount }) => {
    const { montageMediaElements, audioElement, play } = createPausedRecording();
    Object.defineProperty(audioElement, "ended", { value: hasEnded as boolean });
    montageMediaElements.playMoment(createMontageMoment(5000), [], RUNNING, 0);
    expect(play).toHaveBeenCalledTimes(playCount as number);
  });

  it("starts the originals after “Abspielen” and lets the playhead wait until they are heard", () => {
    // Given: the warm-up at 5 s has begun, with nothing heard yet
    const { montageMediaElements, audioElement, play } = createPausedRecording();
    montageMediaElements.startMoment(createMontageMoment(5000), [], RUNNING, 0);
    expect(play).toHaveBeenCalledTimes(1);
    expect(montageMediaElements.advanceStart(50)).toBe(false);

    // When: the sound begins
    audioElement.currentTime = 5.02;

    // Then
    expect(montageMediaElements.advanceStart(100)).toBe(true);
  });

  it.each`
    playbackRate | wantedMs | currentSeconds | movedPlayheadMs | case
    ${1}         | ${5120}  | ${5.1}         | ${-2}           | ${"lets a small drift be, and the playhead go along"}
    ${1}         | ${6100}  | ${6.35}        | ${0}            | ${"sets an original that fell behind a little ahead of the playhead"}
    ${4}         | ${5250}  | ${5.1}         | ${-15}          | ${"allows more drift at a higher speed"}
  `("$case", ({ playbackRate, wantedMs, currentSeconds, movedPlayheadMs }) => {
    // Given: the original runs and stands at 5.1 s
    const { montageMediaElements, audioElement } = createPausedRecording();
    const playbackState = { ...RUNNING, playbackRate: playbackRate as number };
    montageMediaElements.playMoment(createMontageMoment(5000), [], playbackState, 0);
    audioElement.currentTime = 5.1;
    // When
    const playheadCorrectionMs = montageMediaElements.playMoment(
      createMontageMoment(wantedMs as number),
      [],
      playbackState,
      100,
    );
    // Then
    expect(audioElement.currentTime).toBeCloseTo(currentSeconds as number, 3);
    expect(playheadCorrectionMs).toBeCloseTo(movedPlayheadMs as number, 3);
  });

  it("sets an original exactly while paused", () => {
    const { montageMediaElements, audioElement } = createPausedRecording();
    montageMediaElements.showMoment(createMontageMoment(5200), [], PAUSED);
    expect(audioElement.currentTime).toBeCloseTo(5.2, 3);
  });

  it("lets a jump under way finish while playing, and jumps at once while paused", () => {
    const { montageMediaElements, audioElement } = createPausedRecording();
    montageMediaElements.startMoment(createMontageMoment(5000), [], RUNNING, 0);
    montageMediaElements.advanceStart(1000);
    Object.defineProperty(audioElement, "seeking", { value: true });
    montageMediaElements.playMoment(createMontageMoment(5000), [], RUNNING, 1000);
    const { currentTime: cuedSeconds } = audioElement;
    montageMediaElements.playMoment(createMontageMoment(8000), [], RUNNING, 4000);
    expect(audioElement.currentTime).toBe(cuedSeconds);
    montageMediaElements.showMoment(createMontageMoment(8000), [], PAUSED);
    expect(audioElement.currentTime).toBe(8);
  });

  it.each`
    seekDurationMs | currentSeconds | case
    ${500}         | ${9.5}         | ${"aims ahead by half as much again as the last jump took, times the speed"}
    ${30_000}      | ${12}          | ${"aims at most two seconds ahead, times the speed"}
  `("$case", ({ seekDurationMs, currentSeconds }) => {
    // Given: at double speed, a jump in this original that takes a while
    const { montageMediaElements, audioElement } = createPausedRecording();
    const playbackState = { ...RUNNING, playbackRate: 2 };
    Object.defineProperty(audioElement, "seeking", { value: true });
    montageMediaElements.playMoment(createMontageMoment(5000), [], playbackState, 1000);
    // When: it arrives, and the playhead has run on
    Object.defineProperty(audioElement, "seeking", { value: false });
    montageMediaElements.playMoment(createMontageMoment(8000), [], playbackState, 1000 + (seekDurationMs as number));
    // Then
    expect(audioElement.currentTime).toBeCloseTo(currentSeconds as number, 3);
  });

  it("loads an original of the next shot into an element of its own, waiting at its place", () => {
    // Given: the recording runs at 5 s, and the next shot plays it from 60 s on
    const { stageElement, montageMediaElements, audioElement } = createPausedRecording();
    const upcomingMoment = { montageMoment: createMontageMoment(60_000, 1), untilDurationMs: 3000 };
    // When
    montageMediaElements.playMoment(createMontageMoment(5000), [], RUNNING, 0, upcomingMoment);
    // Then
    const [playedElement, upcomingElement] = stageElement.querySelectorAll("audio");
    expect(playedElement).toBe(audioElement);
    expect(playedElement!.currentTime).toBe(5);
    expect(upcomingElement).toMatchObject({ currentTime: 60, paused: true });
  });

  it("loads nothing for the next shot when the original runs on into it", () => {
    const { stageElement, montageMediaElements } = createPausedRecording();
    const upcomingMoment = { montageMoment: createMontageMoment(8010, 1), untilDurationMs: 3000 };
    montageMediaElements.playMoment(createMontageMoment(5000), [], RUNNING, 0, upcomingMoment);
    expect(stageElement.querySelectorAll("audio")).toHaveLength(1);
  });

  it("keeps the media element while the original runs on into the next shot, and halts it where it ends", () => {
    const { stageElement, montageMediaElements, audioElement } = createPausedRecording();
    montageMediaElements.playMoment(createMontageMoment(5000), [], RUNNING, 0);
    const pause = vi.spyOn(audioElement, "pause");
    audioElement.currentTime = 5.1;
    montageMediaElements.playMoment(createMontageMoment(5100, 1), [], RUNNING, 100);
    expect([...stageElement.querySelectorAll("audio")]).toEqual([audioElement]);
    expect(pause).not.toHaveBeenCalled();
    montageMediaElements.playMoment({ shotIndex: 2, videos: [], sounds: [] }, [], RUNNING, 200);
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
    montageMediaElements.playMoment(
      createMontageMoment(5000),
      [],
      {
        ...RUNNING,
        isMuted: isMuted as boolean,
        audibleAudioTrackIndices: audibleAudioTrackIndices as ReadonlySet<number> | null,
      },
      0,
    );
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
  montageMediaElements.showMoment(createMontageMoment(5000), [], PAUSED);
  const audioElement = stageElement.querySelector("audio")!;
  let isPaused = true;
  const play = vi.fn(async () => {
    isPaused = false;
  });
  Object.defineProperties(audioElement, {
    paused: { get: () => isPaused, configurable: true },
    pause: { value: () => (isPaused = true), configurable: true, writable: true },
    readyState: { value: HAVE_ENOUGH_DATA, configurable: true },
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

// @vitest-environment happy-dom
/** The silent picture beside a playback (`apps/desktop/src/renderer/session/silentVideo.ts`). */
import { describe, expect, it, vi } from "vite-plus/test";
import { keepSilentVideoInStep } from "../../../src/renderer/session/index.ts";

describe("a silent video beside a playback", () => {
  it.each`
    videoSeconds | tempo  | currentTime | playbackRate | case
    ${10}        | ${1}   | ${10}       | ${1}         | ${"in step: runs along"}
    ${9.97}      | ${1}   | ${9.97}     | ${1}         | ${"less than a frame behind: left alone"}
    ${9.9}       | ${1}   | ${9.9}      | ${1.1}       | ${"a tenth of a second behind: runs faster until it has caught up"}
    ${10.1}      | ${1.5} | ${10.1}     | ${1.395}     | ${"ahead at tempo 1,5: runs slower"}
    ${9}         | ${1}   | ${10}       | ${1}         | ${"a second behind: set anew"}
  `("$case", ({ videoSeconds, tempo, currentTime, playbackRate }) => {
    const video = createPlayingVideo(videoSeconds as number, tempo as number);
    keepSilentVideoInStep(video, { positionMediaSeconds: 10, isPlaying: true, playbackRate: tempo as number });
    expect(video.currentTime).toBe(currentTime);
    expect(video.playbackRate).toBeCloseTo(playbackRate as number, 6);
  });

  it("goes back to the chosen tempo as the playback stops", () => {
    const video = createPlayingVideo(9.9, 1);
    keepSilentVideoInStep(video, { positionMediaSeconds: 10, isPlaying: true, playbackRate: 1 });
    keepSilentVideoInStep(video, { positionMediaSeconds: 10, isPlaying: false, playbackRate: 1 });
    expect(video.playbackRate).toBe(1);
    expect(video.pause).toHaveBeenCalledTimes(1);
  });
});

/** A video that plays, as far as the page can tell. */
function createPlayingVideo(currentTime: number, playbackRate: number): HTMLVideoElement {
  const video = document.createElement("video");
  video.currentTime = currentTime;
  video.playbackRate = playbackRate;
  Object.defineProperty(video, "paused", { value: false });
  video.pause = vi.fn();
  return video;
}

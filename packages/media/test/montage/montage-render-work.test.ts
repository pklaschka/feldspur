/** The work of rendering the montage video and how much of it is done (`packages/media/src/montage/montage-render-work.ts`). */
import { toMilliseconds } from "@feldspur/core/time";
import { describe, expect, it } from "vite-plus/test";
import { createRenderWorkProgress } from "../../src/montage/montage-render-work.ts";
import type { MontageShot } from "../../src/montage/montage-shots.ts";

const FPS = 25;

describe("the work of rendering the montage video", () => {
  it.each`
    videoCount | workSeconds
    ${0}       | ${3}
    ${1}       | ${60}
    ${2}       | ${90}
  `("counts a minute with $videoCount videos as $workSeconds seconds", ({ videoCount, workSeconds }) => {
    expect(createRenderWorkProgress([createSegment(videoCount)], FPS).getWorkMs()).toEqual({
      done: 0,
      total: toMilliseconds({ seconds: workSeconds }),
    });
  });

  it("is 0 of 0 when everything comes from the cache", () => {
    expect(createRenderWorkProgress([], FPS).getWorkMs()).toEqual({ done: 0, total: 0 });
  });

  it("counts frames as they are written", () => {
    const segment = createSegment(1);
    const renderWorkProgress = createRenderWorkProgress([segment, createSegment(1)], FPS);
    renderWorkProgress.noteFrames(segment, 30 * FPS);
    expect(renderWorkProgress.getWorkMs()).toEqual({
      done: toMilliseconds({ seconds: 30 }),
      total: toMilliseconds({ minutes: 2 }),
    });
  });

  it("learns on the way how a minute without video compares, without changing the whole", () => {
    // Given: ten minutes with and ten without video, of which the latter take half as long here
    const segments = Array.from({ length: 20 }, (_, index) => createSegment(index % 2));
    const renderWorkProgress = createRenderWorkProgress(segments, FPS);
    const { total } = renderWorkProgress.getWorkMs();
    // When: three of each are finished
    for (const segment of segments.slice(0, 6))
      renderWorkProgress.noteFinished(segment, segment.videos.length ? 2000 : 1000);
    // Then: 9 of 30 seconds of computing are done
    expect(renderWorkProgress.getWorkMs().total).toBe(total);
    expect(renderWorkProgress.getWorkMs().done / total).toBeCloseTo(0.3);
  });
});

/** A segment of one minute with this many videos running at the same time. */
function createSegment(videoCount: number) {
  return {
    startFrame: 0,
    endFrame: 60 * FPS,
    videos: Array.from({ length: videoCount }, () => ({})),
  } as unknown as MontageShot;
}

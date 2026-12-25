/**
 * How much work rendering the montage video is, before and while it is rendered. A minute without running video is
 * created from sixty stills and takes a fraction of a minute with video, so the length of the montage alone says little
 * about how long the rest takes (a field day of nine hours can hold one hour of video).
 *
 * Context: `renderMontage` (`montage-video.ts`) reports its progress in this measure, the app estimates the duration
 * with it (`apps/desktop/src/main/export-duration.ts`, `export-workload.ts`). The unit is one second of montage in which
 * one video runs; resolution and frame rate are not part of it (`getPictureScale`).
 */
import type { MontageFormat } from "./layout.ts";
import { type MontageShot, planShots } from "./montage-shots.ts";
import type { SessionTranscript } from "./session-transcript.ts";

/**
 * A second without running video, compared with one in which one runs. Lies between two findings of 24.12.2026:
 * 0.02 of the processor time with libx264 (measured), and some 0.1 in the export of a whole field day on a Mac (worked
 * out from the segments and times noted during it), where the graphics chip encodes and drawing the overlays counts.
 */
const STILL_RENDER_WORK = 0.05;
/**
 * What each further video running at the same time adds: it is decoded and scaled, but encoded together. Measured: 0.2
 * at 720p, 0.6 at 360p.
 */
const FURTHER_VIDEO_RENDER_WORK = 0.5;

/** Work of rendering `frameCount` frames of a shot, in seconds of montage with one running video. */
function getShotRenderWorkSeconds(
  shot: MontageShot,
  frameCount: number,
  fps: number,
  stillRenderWork = STILL_RENDER_WORK,
): number {
  const videoCount = shot.videos.length;
  const workPerSecond = videoCount === 0 ? stillRenderWork : 1 + (videoCount - 1) * FURTHER_VIDEO_RENDER_WORK;
  return (frameCount / fps) * workPerSecond;
}

const countFrames = (shot: MontageShot) => shot.endFrame - shot.startFrame;

const sumRenderWorkSeconds = (shots: readonly MontageShot[], fps: number, stillRenderWork?: number) =>
  shots.reduce(
    (workSeconds, shot) => workSeconds + getShotRenderWorkSeconds(shot, countFrames(shot), fps, stillRenderWork),
    0,
  );

/** Work of rendering the whole montage video, in seconds of montage with one running video. */
export const getMontageRenderWorkSeconds = (sessionTranscript: SessionTranscript, { fps }: MontageFormat): number =>
  sumRenderWorkSeconds(planShots(sessionTranscript, fps), fps);

/** From this many finished segments with and as many without video on, their own times say how they compare. */
const MEASURED_FROM_SEGMENT_COUNT = 3;

/**
 * Follows how much of the rendering is done while `renderMontage` runs. How a second without video compares with one
 * with video differs per computer; as soon as segments of both kinds are finished, the times they took replace
 * `STILL_RENDER_WORK`. Only the share that is done changes with that, the whole work stays the one estimated before.
 *
 * @param segmentsToRender The segments that do not come from the cache.
 */
export function createRenderWorkProgress(segmentsToRender: readonly MontageShot[], fps: number) {
  const totalWorkSeconds = sumRenderWorkSeconds(segmentsToRender, fps);
  const doneFrameCounts = new Map<MontageShot, number>();
  const finished = {
    withVideo: { segmentCount: 0, workSeconds: 0, durationMs: 0 },
    withoutVideo: { segmentCount: 0, workSeconds: 0, durationMs: 0 },
  };
  const getStillRenderWork = () => {
    const { withVideo, withoutVideo } = finished;
    if (Math.min(withVideo.segmentCount, withoutVideo.segmentCount) < MEASURED_FROM_SEGMENT_COUNT)
      return STILL_RENDER_WORK;
    // `workSeconds` of the segments without video counts them as if a second of them were a whole second of work.
    return (
      withoutVideo.durationMs / withoutVideo.workSeconds / Math.max(1e-6, withVideo.durationMs / withVideo.workSeconds)
    );
  };
  return {
    /** Notes how many frames of a segment are rendered so far. */
    noteFrames: (segment: MontageShot, doneFrameCount: number) => void doneFrameCounts.set(segment, doneFrameCount),
    /** Notes that a segment is finished, and how long it took. */
    noteFinished: (segment: MontageShot, durationMs: number) => {
      doneFrameCounts.set(segment, countFrames(segment));
      const finishedKind = segment.videos.length ? finished.withVideo : finished.withoutVideo;
      finishedKind.segmentCount++;
      finishedKind.workSeconds += getShotRenderWorkSeconds(segment, countFrames(segment), fps, 1);
      finishedKind.durationMs += durationMs;
    },
    /** The work done and the whole work; 0 of 0 if there is nothing to render. */
    getWorkSeconds: (): { done: number; total: number } => {
      const stillRenderWork = getStillRenderWork();
      const measuredTotal = sumRenderWorkSeconds(segmentsToRender, fps, stillRenderWork);
      const measuredDone = [...doneFrameCounts].reduce(
        (workSeconds, [segment, frameCount]) =>
          workSeconds + getShotRenderWorkSeconds(segment, frameCount, fps, stillRenderWork),
        0,
      );
      const doneRenderWorkFraction = measuredTotal > 0 ? Math.min(1, measuredDone / measuredTotal) : 0;
      return { done: totalWorkSeconds * doneRenderWorkFraction, total: totalWorkSeconds };
    },
  };
}

/**
 * The playback of one `<video>` element in the form the lightbox of a video needs (`VideoLightboxPlayback`), for a room
 * that has no playback of its own: the element plays picture and sound itself, and this reports where it is.
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { seekMediaElement } from "../../sound/index.ts";
import type { VideoLightboxPlayback } from "./videoLightboxPlayback.ts";

/** The playback of a `<video>` element: what the lightbox follows, and what its buttons and keys do. */
export interface VideoElementPlayback extends VideoLightboxPlayback {
  /**
   * Takes the element to play, in an effect of the component that draws it.
   *
   * @returns What lets go of the element again; it pauses then.
   */
  attach(videoElement: HTMLVideoElement): () => void;
  /** Plays, or pauses while it plays; a video that has ended starts over. */
  togglePlayback(): void;
  /** Goes on (or, negative, back) by a stretch in ms, within the video. */
  skip(deltaDurationMs: number): void;
}

/** What the element reports when its point or its playing changes. */
const CHANGE_EVENT_TYPES = ["play", "pause", "ended", "seeking", "seeked", "timeupdate", "loadedmetadata"] as const;

/** Makes the playback of a `<video>` element that is attached later (`attach`); until then it is at 0. */
export function createVideoElementPlayback(): VideoElementPlayback {
  let attachedElement: HTMLVideoElement | null = null;
  let frameRequestId: number | null = null;
  const listeners = new Set<() => void>();
  const report = () => {
    for (const listener of listeners) listener();
  };
  const isPlaying = () => attachedElement !== null && !attachedElement.paused && !attachedElement.ended;
  // The element reports its point only a few times a second; the playhead of the seek bar moves with every frame.
  const reportEachFrameWhilePlaying = () => {
    report();
    frameRequestId = isPlaying() ? requestAnimationFrame(reportEachFrameWhilePlaying) : null;
  };
  const reportChange = () => {
    if (frameRequestId === null) reportEachFrameWhilePlaying();
  };
  const seek = (positionMediaMs: number) => {
    if (!attachedElement) return;
    const { duration: durationSeconds } = attachedElement;
    const positionMediaSeconds = Math.max(0, positionMediaMs / SECOND_DURATION_MS);
    // A file that reports no length (a stream without an end) has no end to keep to; the browser goes as far as it can.
    const endMediaSeconds = Number.isFinite(durationSeconds) ? durationSeconds : Infinity;
    seekMediaElement(attachedElement, Math.min(endMediaSeconds, positionMediaSeconds));
    report();
  };
  return {
    attach(videoElement) {
      attachedElement = videoElement;
      const listening = new AbortController();
      for (const eventType of CHANGE_EVENT_TYPES)
        videoElement.addEventListener(eventType, reportChange, { signal: listening.signal });
      report();
      return () => {
        listening.abort();
        if (frameRequestId !== null) cancelAnimationFrame(frameRequestId);
        frameRequestId = null;
        videoElement.pause();
        attachedElement = null;
        report();
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => ({
      positionMediaMs: (attachedElement?.currentTime ?? 0) * SECOND_DURATION_MS,
      isPlaying: isPlaying(),
    }),
    seek,
    togglePlayback() {
      if (!attachedElement) return;
      if (isPlaying()) return attachedElement.pause();
      if (attachedElement.ended) attachedElement.currentTime = 0;
      // A video that cannot play stays on its frame; the lightbox says why (`onError` of the element).
      attachedElement.play().catch(() => {});
    },
    skip(deltaDurationMs) {
      if (attachedElement) seek(attachedElement.currentTime * SECOND_DURATION_MS + deltaDurationMs);
    },
  };
}

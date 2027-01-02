/**
 * Playback of the montage from the originals, for the embedded viewer: plays the recordings at the places where they
 * would be in the montage video, with tags over the picture that say what runs. Nothing is rendered.
 *
 * To the viewer's script the playback looks like a `<video>` (`videoStandIn.ts`). Inside, a playhead of its own sets
 * the pace (`montagePlayheadController.ts`), and the media elements of the originals are kept in step with it
 * (`montageMediaElements.ts`) instead of setting the time themselves. The tags over the picture come from
 * `montageStage.ts`.
 */
import { toMilliseconds, type MonotonicMs } from "@feldspur/core/time";
import type { ViewerHost } from "@feldspur/media/viewer-runtime";
import type { MontagePreview } from "../../../../../shared/api/index.ts";
import {
  MontageMediaElements,
  type MontageOriginals,
  type MontageSoundSettings,
  type UpcomingMontageMoment,
} from "./montageMediaElements.ts";
import { findShotIndexAt } from "../../../../model/index.ts";
import { getMontageMomentAt, type MontageMoment } from "./montageMoment.ts";
import { MontagePlayheadController } from "./montagePlayheadController.ts";
import { MontageStage } from "./montageStage.ts";
import { createVideoStandIn } from "./videoStandIn.ts";

/** What the montage player needs beside the montage. */
export interface MontagePreviewPlayerInput {
  /** The stage (`#video-element` of the skeleton): the player puts its videos and the tags over them there. */
  stageElement: HTMLElement;
  montagePreview: MontagePreview;
  montageOriginals: MontageOriginals;
  /** Called once per original that is there but cannot be played. */
  onUnplayable: (sourceId: string) => void;
}

/** The playback as the viewer needs it, and what the page does with it (room left, pencil, page going away). */
export interface MontagePreviewPlayer extends ViewerHost {
  /** Stops playing; nothing happens while paused. */
  pause: () => void;
  /** Stops playing for good and lets go of the originals, as the page goes away. */
  release: () => void;
}

/** What brings the originals and the tags on the stage to the playhead. */
interface StageSync {
  /** Brings picture, sound and tags to where the playhead is now. */
  syncStage: () => void;
  /**
   * Does the same, but only when the playhead is in another shot than last time: cheap enough for every frame, so a
   * picture that begins while the montage plays is seen from its first frame on.
   */
  syncStageInNewShot: () => void;
  /**
   * Begins the warm-up where the playhead is: it is held there until the originals start together. Only while the
   * playhead plays.
   */
  startStage: () => void;
  /**
   * Called every frame during the warm-up; does nothing after it. Starts the originals together once all of them are
   * loaded (or the longest wait is over); once they are heard, the playhead runs.
   */
  updateWarmUp: () => void;
  /** Lets go of the originals. */
  release: () => void;
}

/** How often the originals are brought to the playhead while it runs, in ms. */
const SYNC_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/** The originals of the next shot are loaded this long before it begins. */
const PREPARATION_DURATION_MS = toMilliseconds({ seconds: 5 });

/**
 * Builds the stage (video cells, audio sources, tags over the picture) and returns the playback. It is at the start of
 * the montage and never starts playing by itself.
 */
export function createMontagePreviewPlayer(input: MontagePreviewPlayerInput): MontagePreviewPlayer {
  const frameWindow = input.stageElement.ownerDocument.defaultView ?? window;
  const montagePlayheadController = new MontagePlayheadController(input.montagePreview.durationMs);
  const soundSettings: MontageSoundSettings = { volume: 1, isMuted: false, audibleAudioTrackIndices: null };
  const videoEvents = new EventTarget();
  const emitVideoEvent = (eventName: string) => videoEvents.dispatchEvent(new Event(eventName));
  const getNowMonotonicMs = () => frameWindow.performance.now();
  const stageSync = createStageSync(input, montagePlayheadController, soundSettings, getNowMonotonicMs);
  const { syncStage } = stageSync;
  const { play, pause } = createPlayPause(frameWindow, montagePlayheadController, stageSync, emitVideoEvent);

  // The stage shows the first moment without playing.
  syncStage();

  return {
    video: createVideoStandIn({
      montagePlayheadController,
      soundSettings,
      videoEvents,
      emitVideoEvent,
      syncStage,
      seekTo: (montageMs) => {
        montagePlayheadController.seekTo(montageMs, getNowMonotonicMs());
        if (montagePlayheadController.isPlaying) stageSync.startStage();
        else syncStage();
      },
      play,
      pause,
      getNowMonotonicMs,
    }),
    mix: (audioTrackIndices) => {
      soundSettings.audibleAudioTrackIndices = audioTrackIndices ? new Set(audioTrackIndices) : null;
      syncStage();
    },
    handlesShortcuts: true,
    pause,
    release: () => {
      pause();
      stageSync.release();
    },
  };
}

/** Puts the originals and the tags on the stage and keeps them at the playhead. */
function createStageSync(
  input: MontagePreviewPlayerInput,
  montagePlayheadController: MontagePlayheadController,
  soundSettings: Readonly<MontageSoundSettings>,
  getNowMonotonicMs: () => MonotonicMs,
): StageSync {
  const { stageElement, montagePreview, montageOriginals, onUnplayable } = input;
  const montageStage = new MontageStage(stageElement, montagePreview);
  /** What is on the stage now: the moment, the cells of its videos, and how it is to run and sound. */
  const readStage = () => {
    const montageMoment = getMontageMomentAt(montagePreview, montagePlayheadController.positionMontageMs);
    const { isPlaying, playbackRate } = montagePlayheadController;
    const videoCells = montageStage.getVideoCells(montageMoment.videos.length);
    return { montageMoment, videoCells, playbackState: { isPlaying, playbackRate, ...soundSettings } };
  };
  /** The shot on the stage, as index in `montagePreview.shots`. */
  let syncedShotIndex = -1;
  const showTags = (montageMoment: MontageMoment) =>
    montageStage.show(montageMoment, montagePlayheadController.positionMontageMs, (sourceId) =>
      montageMediaElements.getOriginalProblem(sourceId),
    );
  const syncStage = () => {
    const { montageMoment, videoCells, playbackState } = readStage();
    syncedShotIndex = montageMoment.shotIndex;
    if (playbackState.isPlaying) {
      const upcomingMoment = findUpcomingMoment(montagePreview, montageMoment.shotIndex, montagePlayheadController);
      montagePlayheadController.moveBy(
        montageMediaElements.update(montageMoment, videoCells, playbackState, getNowMonotonicMs(), upcomingMoment),
      );
    } else montageMediaElements.showMoment(montageMoment, videoCells, playbackState);
    showTags(montageMoment);
  };
  const montageMediaElements = new MontageMediaElements(stageElement, montageOriginals, (sourceId) => {
    syncStage();
    onUnplayable(sourceId);
  });
  return {
    syncStage,
    syncStageInNewShot: () => {
      const shotIndex = findShotIndexAt(montagePreview.shots, montagePlayheadController.positionMontageMs);
      if (shotIndex !== syncedShotIndex) syncStage();
    },
    startStage: () => {
      montagePlayheadController.hold();
      const { montageMoment, videoCells, playbackState } = readStage();
      syncedShotIndex = montageMoment.shotIndex;
      const upcomingMoment = findUpcomingMoment(montagePreview, montageMoment.shotIndex, montagePlayheadController);
      montageMediaElements.startMoment(montageMoment, videoCells, playbackState, getNowMonotonicMs(), upcomingMoment);
      showTags(montageMoment);
    },
    updateWarmUp: () => {
      if (montagePlayheadController.isHeld && montageMediaElements.updateWarmUp(getNowMonotonicMs()))
        montagePlayheadController.letGo(getNowMonotonicMs());
    },
    release: () => montageMediaElements.release(),
  };
}

/** The next shot, once the running playhead is near enough for its originals to be loaded. */
function findUpcomingMoment(
  montagePreview: MontagePreview,
  shotIndex: number,
  { positionMontageMs, playbackRate }: MontagePlayheadController,
): UpcomingMontageMoment | null {
  const nextShot = montagePreview.shots[shotIndex + 1];
  if (!nextShot) return null;
  const untilDurationMs = nextShot.fromMontageMs - positionMontageMs;
  if (untilDurationMs > PREPARATION_DURATION_MS * playbackRate) return null;
  return { montageMoment: getMontageMomentAt(montagePreview, nextShot.fromMontageMs), untilDurationMs };
}

/**
 * Lets the playhead run, and the stage with it. Two clocks move the playhead: the frames of the window, so its mark
 * glides and each shot is seen from its first frame on, and an interval that keeps the originals in step. The interval
 * alone runs on while the window is minimized or covered, where Chromium draws no frames, so for someone who only
 * listens the next recording sets in all the same.
 *
 * After “Abspielen” the originals warm up first, at most half a second, and the playhead waits for them (`JointStart`);
 * to the viewer it plays from the start.
 *
 * @param emitVideoEvent Tells the viewer what happened, by the name of the event of a `<video>`.
 */
function createPlayPause(
  frameWindow: Window,
  montagePlayheadController: MontagePlayheadController,
  { syncStage, syncStageInNewShot, startStage, updateWarmUp }: StageSync,
  emitVideoEvent: (eventName: string) => void,
): { play: () => void; pause: () => void } {
  let animationFrameId = 0;
  let syncIntervalId = 0;
  const stopClocks = () => {
    frameWindow.cancelAnimationFrame(animationFrameId);
    frameWindow.clearInterval(syncIntervalId);
  };
  const updatePlayheadWithFrame = () => {
    updateWarmUp();
    montagePlayheadController.advanceTo(frameWindow.performance.now());
    syncStageInNewShot();
    animationFrameId = frameWindow.requestAnimationFrame(updatePlayheadWithFrame);
  };
  // Runs every 100 ms while the montage plays (`SYNC_INTERVAL_DURATION_MS`), also while the window draws nothing: moves
  // the playhead on, brings picture, sound and tags to it, and at the end of the montage stops and tells the viewer.
  const update = () => {
    updateWarmUp();
    montagePlayheadController.advanceTo(frameWindow.performance.now());
    syncStage();
    if (montagePlayheadController.isPlaying) return;
    // Only the end of the montage stops the playhead while the clocks run, whoever moved it there.
    stopClocks();
    emitVideoEvent("pause");
    emitVideoEvent("ended");
  };
  return {
    play: () => {
      if (montagePlayheadController.isPlaying) return;
      stopClocks();
      montagePlayheadController.start(frameWindow.performance.now());
      startStage();
      emitVideoEvent("play");
      emitVideoEvent("playing");
      animationFrameId = frameWindow.requestAnimationFrame(updatePlayheadWithFrame);
      syncIntervalId = frameWindow.setInterval(update, SYNC_INTERVAL_DURATION_MS);
    },
    pause: () => {
      if (!montagePlayheadController.isPlaying) return;
      montagePlayheadController.stop(frameWindow.performance.now());
      stopClocks();
      syncStage();
      emitVideoEvent("pause");
    },
  };
}

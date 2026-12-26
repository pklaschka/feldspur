/**
 * Playback of the montage from the originals, for the embedded viewer: plays the recordings at the places where they
 * would stand in the montage video, with tags over the picture that say what runs. Nothing is rendered.
 *
 * To the viewer's script the playback looks like a `<video>` (`videoStandIn.ts`). Inside, a playhead of its own sets
 * the pace (`montagePlayheadController.ts`), and the media elements of the originals are kept in step with it
 * (`montageMediaElements.ts`) instead of setting the time themselves. The tags over the picture come from
 * `montageStage.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ViewerHost } from "@feldspur/media/viewer-runtime";
import type { MontagePreview } from "../../../../../shared/api.ts";
import { MontageMediaElements, type MontageOriginals, type MontageSoundSettings } from "./montageMediaElements.ts";
import { getMontageMomentAt } from "./montageMoment.ts";
import { MontagePlayheadController } from "./montagePlayheadController.ts";
import { MontageStage } from "./montageStage.ts";
import { createVideoStandIn } from "./videoStandIn.ts";

/** How often the originals are brought to the playhead while it runs, in ms. */
const SYNC_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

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

/**
 * Puts the originals and the tags on the stage.
 *
 * @returns `syncStage` brings picture, sound and tags to where the playhead stands now, `release` lets go of the
 *   originals.
 */
function createStageSync(
  input: MontagePreviewPlayerInput,
  montagePlayheadController: MontagePlayheadController,
  soundSettings: Readonly<MontageSoundSettings>,
): { syncStage: () => void; release: () => void } {
  const { stageElement, montagePreview, montageOriginals, onUnplayable } = input;
  const montageStage = new MontageStage(stageElement, montagePreview);
  const syncStage = () => {
    const montageMs = montagePlayheadController.positionMontageMs;
    const montageMoment = getMontageMomentAt(montagePreview, montageMs);
    montageMediaElements.playMoment(montageMoment, montageStage.getVideoCells(montageMoment.videos.length), {
      isPlaying: montagePlayheadController.isPlaying,
      playbackRate: montagePlayheadController.playbackRate,
      ...soundSettings,
    });
    montageStage.show(montageMoment, montageMs, (sourceId) => montageMediaElements.getOriginalProblem(sourceId));
  };
  const montageMediaElements = new MontageMediaElements(stageElement, montageOriginals, (sourceId) => {
    syncStage();
    onUnplayable(sourceId);
  });
  return { syncStage, release: () => montageMediaElements.release() };
}

/**
 * Lets the playhead run, and the stage with it. Two clocks move the playhead: the frames of the window, so its mark
 * glides, and an interval that keeps the originals in step. The interval alone runs on while the window is minimized or
 * covered, where Chromium draws no frames: whoever only listens hears the next recording set in all the same.
 *
 * @param emitVideoEvent Tells the viewer what happened, by the name of the event of a `<video>`.
 */
function createPlayPause(
  frameWindow: Window,
  montagePlayheadController: MontagePlayheadController,
  syncStage: () => void,
  emitVideoEvent: (eventName: string) => void,
): { play: () => void; pause: () => void } {
  let animationFrameId = 0;
  let syncIntervalId = 0;
  const stopClocks = () => {
    frameWindow.cancelAnimationFrame(animationFrameId);
    frameWindow.clearInterval(syncIntervalId);
  };
  const advanceWithFrame = () => {
    montagePlayheadController.advanceTo(frameWindow.performance.now());
    animationFrameId = frameWindow.requestAnimationFrame(advanceWithFrame);
  };
  const advanceAndSync = () => {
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
      syncStage();
      emitVideoEvent("play");
      emitVideoEvent("playing");
      animationFrameId = frameWindow.requestAnimationFrame(advanceWithFrame);
      syncIntervalId = frameWindow.setInterval(advanceAndSync, SYNC_INTERVAL_DURATION_MS);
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

/**
 * Builds the stage (video cells, audio sources, tags over the picture) and returns the playback. It stands at the
 * start of the montage and never starts playing by itself.
 */
export function createMontagePreviewPlayer(input: MontagePreviewPlayerInput): MontagePreviewPlayer {
  const frameWindow = input.stageElement.ownerDocument.defaultView ?? window;
  const montagePlayheadController = new MontagePlayheadController(input.montagePreview.durationMs);
  const soundSettings: MontageSoundSettings = { volume: 1, isMuted: false, audibleAudioTrackIndices: null };
  const videoEvents = new EventTarget();
  const emitVideoEvent = (eventName: string) => videoEvents.dispatchEvent(new Event(eventName));
  const { syncStage, release } = createStageSync(input, montagePlayheadController, soundSettings);
  const { play, pause } = createPlayPause(frameWindow, montagePlayheadController, syncStage, emitVideoEvent);

  // The stage shows the first moment without playing.
  syncStage();

  return {
    video: createVideoStandIn({
      montagePlayheadController,
      soundSettings,
      videoEvents,
      emitVideoEvent,
      syncStage,
      play,
      pause,
      getNowMs: () => frameWindow.performance.now(),
    }),
    mix: (audioTrackIndices) => {
      soundSettings.audibleAudioTrackIndices = audioTrackIndices ? new Set(audioTrackIndices) : null;
      syncStage();
    },
    handlesShortcuts: true,
    pause,
    release: () => {
      pause();
      release();
    },
  };
}

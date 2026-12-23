/**
 * Playback of the montage from the originals, for the embedded viewer: plays the recordings at the places where they
 * would stand in the montage video, with tags over the picture that say what runs. Nothing is rendered.
 *
 * To the viewer's script the playback looks like a `<video>` (`videoStandIn.ts`). Inside, a playhead of its own sets
 * the pace (`montagePlayhead.ts`), and the media elements of the originals are kept in step with it
 * (`montageMediaElements.ts`) instead of setting the time themselves. The tags over the picture come from
 * `montageStage.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ViewerHost } from "@feldspur/media/viewer-runtime";
import type { MontagePreview } from "../../../../../shared/api.ts";
import { MontageMediaElements, type MontageOriginals, type MontageSoundSettings } from "./montageMediaElements.ts";
import { getMontageMomentAt } from "./montageMoment.ts";
import { MontagePlayhead } from "./montagePlayhead.ts";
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

/** The playback as the viewer needs it, and `pause` for the page (room left, pencil). */
export interface MontagePreviewPlayer extends ViewerHost {
  /** Stops playing; nothing happens while paused. */
  pause: () => void;
}

/**
 * Puts the originals and the tags on the stage.
 *
 * @returns Brings picture, sound and tags to where the playhead stands now.
 */
function createStageSync(
  input: MontagePreviewPlayerInput,
  montagePlayhead: MontagePlayhead,
  soundSettings: Readonly<MontageSoundSettings>,
): () => void {
  const { stageElement, montagePreview, montageOriginals, onUnplayable } = input;
  const montageStage = new MontageStage(stageElement, montagePreview);
  const syncStage = () => {
    const montageMs = montagePlayhead.positionMontageMs;
    const montageMoment = getMontageMomentAt(montagePreview, montageMs);
    montageMediaElements.playMoment(montageMoment, montageStage.getVideoCells(montageMoment.videos.length), {
      isPlaying: montagePlayhead.isPlaying,
      playbackRate: montagePlayhead.playbackRate,
      ...soundSettings,
    });
    montageStage.show(montageMoment, montageMs, (sourceId) => montageMediaElements.getOriginalProblem(sourceId));
  };
  const montageMediaElements = new MontageMediaElements(stageElement, montageOriginals, (sourceId) => {
    syncStage();
    onUnplayable(sourceId);
  });
  return syncStage;
}

/**
 * Lets the playhead run with the frames of the window, and the stage with it.
 *
 * @param emitVideoEvent Tells the viewer what happened, by the name of the event of a `<video>`.
 */
function createPlayPause(
  frameWindow: Window,
  montagePlayhead: MontagePlayhead,
  syncStage: () => void,
  emitVideoEvent: (eventName: string) => void,
): { play: () => void; pause: () => void } {
  let animationFrameId = 0;
  let syncedAtMs = 0;
  const runOneFrame = (nowMs: number) => {
    if (montagePlayhead.advanceTo(nowMs)) {
      syncStage();
      emitVideoEvent("pause");
      emitVideoEvent("ended");
      return;
    }
    if (nowMs - syncedAtMs >= SYNC_INTERVAL_DURATION_MS) {
      syncedAtMs = nowMs;
      syncStage();
    }
    animationFrameId = frameWindow.requestAnimationFrame(runOneFrame);
  };
  return {
    play: () => {
      if (montagePlayhead.isPlaying) return;
      montagePlayhead.start(frameWindow.performance.now());
      syncedAtMs = 0;
      syncStage();
      emitVideoEvent("play");
      emitVideoEvent("playing");
      animationFrameId = frameWindow.requestAnimationFrame(runOneFrame);
    },
    pause: () => {
      if (!montagePlayhead.isPlaying) return;
      montagePlayhead.stop(frameWindow.performance.now());
      frameWindow.cancelAnimationFrame(animationFrameId);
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
  const montagePlayhead = new MontagePlayhead(input.montagePreview.durationMs);
  const soundSettings: MontageSoundSettings = { volume: 1, isMuted: false, audibleAudioTrackIndexes: null };
  const videoEvents = new EventTarget();
  const emitVideoEvent = (eventName: string) => videoEvents.dispatchEvent(new Event(eventName));
  const syncStage = createStageSync(input, montagePlayhead, soundSettings);
  const { play, pause } = createPlayPause(frameWindow, montagePlayhead, syncStage, emitVideoEvent);

  // The stage shows the first moment without playing.
  syncStage();

  return {
    video: createVideoStandIn({
      montagePlayhead,
      soundSettings,
      videoEvents,
      emitVideoEvent,
      syncStage,
      play,
      pause,
      getNowMs: () => frameWindow.performance.now(),
    }),
    mix: (audioTrackIndexes) => {
      soundSettings.audibleAudioTrackIndexes = audioTrackIndexes ? new Set(audioTrackIndexes) : null;
      syncStage();
    },
    handlesShortcuts: true,
    pause,
  };
}

/**
 * What the viewer's script takes for its `<video>` (`ViewerHost.video`): it steers the playback through `currentTime`,
 * `play()`, `playbackRate`, `volume`, `muted` and listens to the same events. Behind it is the montage player
 * (`montagePreviewPlayer.ts`) with its playhead instead of a video file.
 */
import { SECOND_DURATION_MS, type MonotonicMs } from "@feldspur/core/time";
import type { MontageSoundSettings } from "./montageMediaElements.ts";
import type { MontagePlayheadController } from "./montagePlayheadController.ts";

/** What the stand-in passes on to the montage player. */
export interface VideoStandInInput {
  montagePlayheadController: MontagePlayheadController;
  /** Volume and muting as the viewer sets them; the stand-in changes them in place. */
  soundSettings: MontageSoundSettings;
  /** Where the viewer listens. */
  videoEvents: EventTarget;
  /** Tells the viewer what happened, by the name of the event of a `<video>`. */
  emitVideoEvent: (eventName: string) => void;
  /** Brings picture, sound and tags to the playhead and to the sound settings. */
  syncStage: () => void;
  /** Jumps to a position of the montage, playing on from there or paused as before. */
  seekTo: (montageMs: number) => void;
  play: () => void;
  pause: () => void;
  /** The time the playhead runs by, in ms (`performance.now()` of the frame). */
  getNowMonotonicMs: () => MonotonicMs;
}

/**
 * `HTMLMediaElement.readyState` of a media element that can play through (`HAVE_ENOUGH_DATA`): the playhead always can.
 */
const READY_STATE_ENOUGH_DATA = 4;

/** Builds the stand-in. It has only the parts of a `<video>` the viewer uses; the viewer asks no more in the app. */
export function createVideoStandIn(input: VideoStandInInput): HTMLVideoElement {
  const { montagePlayheadController, soundSettings, videoEvents, emitVideoEvent, syncStage, getNowMonotonicMs } = input;
  const videoStandIn = {
    addEventListener: videoEvents.addEventListener.bind(videoEvents),
    removeEventListener: videoEvents.removeEventListener.bind(videoEvents),
    /** The viewer asks for `<source>` children; there are none here. */
    querySelector: () => null,
    readyState: READY_STATE_ENOUGH_DATA,
    duration: montagePlayheadController.durationMs / SECOND_DURATION_MS,
    get currentTime() {
      return montagePlayheadController.positionMontageMs / SECOND_DURATION_MS;
    },
    set currentTime(seconds: number) {
      input.seekTo(seconds * SECOND_DURATION_MS);
      emitVideoEvent("seeking");
      emitVideoEvent("seeked");
      emitVideoEvent("timeupdate");
    },
    get paused() {
      return !montagePlayheadController.isPlaying;
    },
    get playbackRate() {
      return montagePlayheadController.playbackRate;
    },
    set playbackRate(playbackRate: number) {
      montagePlayheadController.setPlaybackRate(playbackRate, getNowMonotonicMs());
      syncStage();
      emitVideoEvent("ratechange");
    },
    get volume() {
      return soundSettings.volume;
    },
    set volume(volume: number) {
      soundSettings.volume = volume;
      syncStage();
    },
    get muted() {
      return soundSettings.isMuted;
    },
    set muted(isMuted: boolean) {
      soundSettings.isMuted = isMuted;
      syncStage();
    },
    play: () => {
      input.play();
      return Promise.resolve();
    },
    pause: input.pause,
  };
  return videoStandIn as unknown as HTMLVideoElement;
}

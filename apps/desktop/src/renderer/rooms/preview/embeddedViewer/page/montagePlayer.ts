/**
 * Playback of the montage from the originals, for the embedded viewer: plays the recordings at the places where they
 * would stand in the montage video, with the same overlays. Nothing is rendered.
 *
 * To the viewer's script the playback looks like a `<video>` (`ViewerHost.video`): the script steers it through
 * `currentTime`, `play()`, `playbackRate`, `volume`, `muted` and listens to the same events. Inside, a clock of its
 * own sets the pace (`montageClock.ts`), and the media elements of the originals are led after it
 * (`montageMediaElements.ts`) instead of setting the time themselves. The overlays are drawn by `montageStage.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ViewerHost } from "@feldspur/media/viewer-runtime";
import type { MontagePreview } from "../../../../../shared/api.ts";
import { MontageClock } from "./montageClock.ts";
import { MontageMediaElements, type MontageOriginals } from "./montageMediaElements.ts";
import { getMontageMomentAt } from "./montageMoment.ts";
import { MontageStage } from "./montageStage.ts";

/** How often the media elements are led after the clock while it runs, in ms. */
const LEAD_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });
/** `HTMLMediaElement.readyState` of a medium that can play through (`HAVE_ENOUGH_DATA`): the clock always can. */
const READY_STATE_ENOUGH_DATA = 4;

/** What the montage player needs beside the montage. */
export interface MontagePlayerInput {
  /** The stage (`#video-element` of the skeleton): the player puts its videos and the canvas there. */
  stageElement: HTMLElement;
  /** The invisible area over the montage ID (`.montage-id-hint`), if the skeleton has one. */
  montageIdHintElement: HTMLElement | null;
  montagePreview: MontagePreview;
  montageOriginals: MontageOriginals;
  /** Called once per original that is there but cannot be played. */
  onUnplayable: (sourceId: string) => void;
}

/** The playback as the viewer needs it, and `pause` for the page (room left, pencil). */
export interface MontagePlayer extends ViewerHost {
  /** Stops playing; nothing happens while paused. */
  pause: () => void;
}

/**
 * Builds the stage (video cells, audio sources, canvas for the overlays) and returns the playback. It stands at the
 * start of the montage and never starts playing by itself.
 */
// long-function: one closure holds the clock and what follows it; the `video` object is a list of short accessors
export function createMontagePlayer(input: MontagePlayerInput): MontagePlayer {
  const { stageElement, montagePreview } = input;
  const frameWindow = stageElement.ownerDocument.defaultView ?? window;
  const montageClock = new MontageClock(montagePreview.durationMs);
  const montageStage = new MontageStage(stageElement, montagePreview, input.montageIdHintElement);
  const events = new EventTarget();
  const emit = (eventName: string) => events.dispatchEvent(new Event(eventName));
  let volume = 1;
  let isMuted = false;
  let audibleTrackIndexes: ReadonlySet<number> | null = null;
  let animationFrameId = 0;

  /** Brings picture, sound and overlays to the clock. */
  const lead = () => {
    const montageMs = montageClock.positionMontageMs;
    const montageMoment = getMontageMomentAt(montagePreview, montageMs);
    montageMediaElements.lead(montageMoment, montageStage.getVideoCells(montageMoment.videos.length), {
      isPlaying: montageClock.isPlaying,
      playbackRate: montageClock.playbackRate,
      volume,
      isMuted,
      audibleTrackIndexes,
    });
    montageStage.draw(montageMoment, montageMs, (sourceId) => montageMediaElements.getOriginalProblem(sourceId));
  };
  const montageMediaElements = new MontageMediaElements(stageElement, input.montageOriginals, (sourceId) => {
    lead();
    input.onUnplayable(sourceId);
  });

  const pause = () => {
    if (!montageClock.isPlaying) return;
    montageClock.stop(frameWindow.performance.now());
    frameWindow.cancelAnimationFrame(animationFrameId);
    lead();
    emit("pause");
  };

  const play = () => {
    if (montageClock.isPlaying) return;
    montageClock.start(frameWindow.performance.now());
    let ledAtMs = 0;
    const followClock = (nowMs: number) => {
      if (montageClock.advanceTo(nowMs)) {
        lead();
        emit("pause");
        emit("ended");
        return;
      }
      if (nowMs - ledAtMs >= LEAD_INTERVAL_DURATION_MS) {
        ledAtMs = nowMs;
        lead();
      }
      animationFrameId = frameWindow.requestAnimationFrame(followClock);
    };
    lead();
    emit("play");
    emit("playing");
    animationFrameId = frameWindow.requestAnimationFrame(followClock);
  };

  const video = {
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    /** The viewer asks for `<source>` children; there are none here. */
    querySelector: () => null,
    readyState: READY_STATE_ENOUGH_DATA,
    duration: montagePreview.durationMs / 1000,
    get currentTime() {
      return montageClock.positionMontageMs / 1000;
    },
    set currentTime(seconds: number) {
      montageClock.advanceTo(frameWindow.performance.now());
      montageClock.seekTo(seconds * 1000);
      emit("seeking");
      lead();
      emit("seeked");
      emit("timeupdate");
    },
    get paused() {
      return !montageClock.isPlaying;
    },
    get playbackRate() {
      return montageClock.playbackRate;
    },
    set playbackRate(playbackRate: number) {
      montageClock.setPlaybackRate(playbackRate, frameWindow.performance.now());
      lead();
      emit("ratechange");
    },
    get volume() {
      return volume;
    },
    set volume(nextVolume: number) {
      volume = nextVolume;
      lead();
    },
    get muted() {
      return isMuted;
    },
    set muted(isNowMuted: boolean) {
      isMuted = isNowMuted;
      lead();
    },
    play: () => {
      play();
      return Promise.resolve();
    },
    pause,
  };

  // The stage shows the first moment without playing. A canvas does not wait for a typeface: draw again once the
  // app's typeface is there, in both weights the overlays use.
  lead();
  const fontFamily = getComputedStyle(stageElement.ownerDocument.documentElement).getPropertyValue("--font-ui");
  const fontFaceSet = stageElement.ownerDocument.fonts;
  if (fontFamily.trim() && fontFaceSet)
    void Promise.all([400, 500, 600, 700].map((weight) => fontFaceSet.load(`${weight} 20px ${fontFamily}`)))
      .catch(() => undefined)
      .then(() => {
        montageStage.invalidate();
        lead();
      });

  return {
    // Only the parts of a `<video>` the viewer uses (see above); it asks no more of the app.
    video: video as unknown as HTMLVideoElement,
    mix: (trackIndexes) => {
      audibleTrackIndexes = trackIndexes ? new Set(trackIndexes) : null;
      lead();
    },
    handlesShortcuts: true,
    pause,
  };
}

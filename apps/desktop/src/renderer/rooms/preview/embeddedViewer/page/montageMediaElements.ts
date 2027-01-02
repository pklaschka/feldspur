/**
 * The media elements of the montage player: the originals themselves, kept in step with the player's
 * playhead. The `<video>` elements (one per cell) and `<audio>` elements are reused; which original runs in which of
 * them follows from the moment of the montage (`montageMoment.ts`).
 */
import { SECOND_DURATION_MS, toMilliseconds, type MonotonicMs } from "@feldspur/core/time";
import type { AppliedVolume } from "@feldspur/core/volume";
import { MAX_TILES } from "@feldspur/media/layout";
import { assignElements } from "./assignElements.ts";
import type { MontageMoment, RunningOriginal } from "./montageMoment.ts";
import {
  applyVolume,
  closeSharedAudioContext,
  CuedMedia,
  JointStart,
  LeadingMedia,
  seekMediaElement,
  setListeningGain,
  StartLatency,
} from "../../../../sound/index.ts";

/** What the player knows about the originals of the montage (from the message `load`). */
export interface MontageOriginals {
  /** Address of each original, by source id. */
  mediaAddressBySourceId: Readonly<Record<string, string>>;
  /** Volume as set on the time axis, by source id; missing: as in the file. */
  appliedVolumeBySourceId: Readonly<Record<string, AppliedVolume>>;
  /** Sources whose original is not at its place: never loaded. */
  missingOriginalSourceIds: ReadonlySet<string>;
  /** Audio track per source (`SessionPreview.audioTrackIndexBySourceId`), for solo and mute. */
  audioTrackIndexBySourceId: Readonly<Record<string, number>>;
}

/** How the montage shall sound, as set in the viewer. */
export interface MontageSoundSettings {
  /** 0 … 1, as a media element takes it. */
  volume: number;
  isMuted: boolean;
  /** The audio tracks to be heard (solo and mute at the device tracks); `null`: all sources. */
  audibleAudioTrackIndices: ReadonlySet<number> | null;
}

/** How the montage shall sound and run right now. */
export interface MontagePlaybackState extends Readonly<MontageSoundSettings> {
  isPlaying: boolean;
  playbackRate: number;
}

/** What the montage plays soon, so its originals can be loaded before. */
export interface UpcomingMontageMoment {
  /** The first moment of the next shot. */
  montageMoment: MontageMoment;
  /** How long until then, in ms of the montage. */
  untilDurationMs: number;
}

/** A cell of the stage, in percent of its width and height. */
export interface StageCell {
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
}

/** An original of a moment in its media element. */
interface LoadedOriginal {
  runningOriginal: RunningOriginal;
  mediaElement: HTMLMediaElement;
  /** Whether it was loaded into the element just now. */
  isNewInElement: boolean;
}

/** While paused the picture shall be the one at the playhead: about one frame of tolerance, in seconds. */
const PAUSED_DRIFT_SECONDS = 0.04;

/**
 * An original of the next shot that will be this near its place when that shot begins runs on in its element: shots
 * begin at whole frames of the montage, the originals do not.
 */
const RUNS_ON_SECONDS = 0.1;

/** An original that begins within this time after “Abspielen” or a jump is loaded before the playhead runs. */
const LOADED_BEFORE_START_DURATION_MS = toMilliseconds({ seconds: 1 });

/**
 * What a start is taken for until one has been measured, in seconds: all originals sound through Web Audio, where the
 * first sound comes at once (`volumeRouting.ts`).
 */
const ASSUMED_START_LATENCY_SECONDS = 0;

/** Why an original shows no picture and gives no sound, each with the notice in its cell, by the name of its file. */
export const ORIGINAL_PROBLEMS = {
  /** The file is not at its place (the room said so with `load`). */
  missing: (fileName) => `Original fehlt: ${fileName}`,
  /** The file is there, but the media element reported an error. */
  unplayable: (fileName) => `${fileName} lässt sich nicht abspielen`,
} as const satisfies Record<string, (fileName: string) => string>;
/** Why an original shows no picture and gives no sound (`ORIGINAL_PROBLEMS`). */
export type OriginalProblem = keyof typeof ORIGINAL_PROBLEMS;

/**
 * The originals as media elements inside the stage. `showMoment` shows a moment of the paused montage; `startMoment`
 * and `updateWarmUp` let its originals start together, `update` keeps them in step while the montage runs. An
 * original that cannot play is reported once and from then on left out.
 */
export class MontageMediaElements {
  readonly #originals: MontageOriginals;
  readonly #onUnplayable: (sourceId: string) => void;
  /** One per cell of the stage, and more where the next shot is loaded beside the one that plays. */
  readonly #videoElements: HTMLVideoElement[];
  readonly #stageElement: HTMLElement;
  /** As many as audio sources have sounded at once so far: a session with one recorder needs one, not a reserve. */
  readonly #audioElements: HTMLAudioElement[] = [];
  readonly #unplayableOriginalSourceIds = new Set<string>();
  readonly #cuedMediaByElement = new Map<HTMLMediaElement, CuedMedia<HTMLMediaElement>>();
  readonly #startLatency = new StartLatency(ASSUMED_START_LATENCY_SECONDS);
  readonly #leadingMedia = new LeadingMedia();
  #jointStart: JointStart | null = null;

  /**
   * @param stageElement The stage; the elements are appended to it, the videos placed in percent of its size.
   * @param onUnplayable Called once per original whose media element reports an error.
   */
  constructor(stageElement: HTMLElement, originals: MontageOriginals, onUnplayable: (sourceId: string) => void) {
    this.#stageElement = stageElement;
    this.#originals = originals;
    this.#onUnplayable = onUnplayable;
    this.#videoElements = Array.from({ length: MAX_TILES }, () => this.#createVideoElement());
  }

  /** Why an original cannot run; `null`: nothing known against it. */
  getOriginalProblem(sourceId: string): OriginalProblem | null {
    if (this.#originals.missingOriginalSourceIds.has(sourceId) || !this.#originals.mediaAddressBySourceId[sourceId])
      return "missing";
    return this.#unplayableOriginalSourceIds.has(sourceId) ? "unplayable" : null;
  }

  /**
   * Shows a moment of the paused montage: each original is paused at its place.
   *
   * @param videoCells The cell of each video of `montageMoment.videos`, in the same order; as in the methods below.
   */
  showMoment(
    montageMoment: MontageMoment,
    videoCells: readonly StageCell[],
    playbackState: MontagePlaybackState,
  ): void {
    this.#jointStart = null;
    for (const { mediaElement, runningOriginal } of this.#setUpMomentMediaElements(
      montageMoment,
      videoCells,
      playbackState,
    )) {
      const wantedSeconds = runningOriginal.atMediaMs / SECOND_DURATION_MS;
      if (Math.abs(mediaElement.currentTime - wantedSeconds) > PAUSED_DRIFT_SECONDS)
        seekMediaElement(mediaElement, wantedSeconds);
    }
    for (const cuedMedia of this.#cuedMediaByElement.values()) cuedMedia.stop();
  }

  /**
   * Begins the warm-up at a moment of the montage: its originals go to their places and start together. Until
   * `updateWarmUp` says so, the playhead waits there.
   *
   * @param upcomingMoment The next shot, once it is near enough to be loaded; what begins there very soon
   *   (`LOADED_BEFORE_START_DURATION_MS`) is waited for too.
   */
  startMoment(
    montageMoment: MontageMoment,
    videoCells: readonly StageCell[],
    playbackState: MontagePlaybackState,
    nowMonotonicMs: MonotonicMs,
    upcomingMoment: UpcomingMontageMoment | null = null,
  ): void {
    for (const cuedMedia of this.#cuedMediaByElement.values()) cuedMedia.stop();
    const startingOriginals = this.#setUpMomentMediaElements(montageMoment, videoCells, playbackState);
    const startingMedia = startingOriginals.map(({ mediaElement, runningOriginal }) => {
      const cuedMedia = this.#cuedMediaByElement.get(mediaElement)!;
      cuedMedia.cueAt(runningOriginal.atMediaMs / SECOND_DURATION_MS, nowMonotonicMs);
      return cuedMedia;
    });
    const startingElements = new Set(startingOriginals.map(({ mediaElement }) => mediaElement));
    const upcomingOriginals = upcomingMoment
      ? this.#cueUpcomingMoment(upcomingMoment, startingElements, playbackState, nowMonotonicMs)
      : [];
    const { playbackRate } = playbackState;
    const isUpcomingSoon =
      upcomingMoment !== null && upcomingMoment.untilDurationMs / playbackRate <= LOADED_BEFORE_START_DURATION_MS;
    const awaitedMedia = isUpcomingSoon ? upcomingOriginals.map(({ cuedMedia }) => cuedMedia) : [];
    this.#jointStart = new JointStart(startingMedia, playbackRate, nowMonotonicMs, awaitedMedia);
  }

  /**
   * Called every frame during the warm-up. Starts the originals together once all of them are loaded (or the longest
   * wait is over) and checks whether they are heard yet.
   *
   * @returns Whether the warm-up is over and the playhead may run.
   */
  updateWarmUp(nowMonotonicMs: MonotonicMs): boolean {
    if (this.#jointStart && !this.#jointStart.update(nowMonotonicMs)) return false;
    this.#jointStart = null;
    return true;
  }

  /**
   * Keeps picture and sound at the running playhead, and loads the originals of the next shot, so they come in on time.
   * During the warm-up only the cells and the sound settings are brought up to date.
   *
   * @param upcomingMoment The next shot, once it is near enough to be loaded.
   * @returns By how much to move the playhead on so that it goes along with the sound, in ms of the montage.
   */
  update(
    montageMoment: MontageMoment,
    videoCells: readonly StageCell[],
    playbackState: MontagePlaybackState,
    nowMonotonicMs: MonotonicMs,
    upcomingMoment: UpcomingMontageMoment | null = null,
  ): number {
    const playedOriginals = this.#setUpMomentMediaElements(montageMoment, videoCells, playbackState);
    if (this.#jointStart) return 0;
    const playedElements = new Set(playedOriginals.map(({ mediaElement }) => mediaElement));
    const upcomingElements = upcomingMoment
      ? this.#prepareMoment(upcomingMoment, playedElements, playbackState, nowMonotonicMs)
      : new Set<HTMLMediaElement>();
    for (const [mediaElement, cuedMedia] of this.#cuedMediaByElement)
      if (!playedElements.has(mediaElement) && !upcomingElements.has(mediaElement)) cuedMedia.stop();
    const followingMedia = playedOriginals.map(({ mediaElement, runningOriginal, isNewInElement }) => {
      const cuedMedia = this.#cuedMediaByElement.get(mediaElement)!;
      const mediaSeconds = runningOriginal.atMediaMs / SECOND_DURATION_MS;
      if (isNewInElement || cuedMedia.needsCueAt(mediaSeconds)) cuedMedia.cueAt(mediaSeconds, nowMonotonicMs);
      return { cuedMedia, mediaSeconds };
    });
    return this.#leadingMedia.update(followingMedia, playbackState.playbackRate, nowMonotonicMs) * SECOND_DURATION_MS;
  }

  /**
   * Lets go of the originals as the page goes away: what they have loaded and decoded is given back at once instead of
   * whenever Chromium tidies up. Nothing can be played afterwards.
   */
  release(): void {
    for (const mediaElement of [...this.#videoElements, ...this.#audioElements]) {
      delete mediaElement.dataset.sourceId;
      this.#cuedMediaByElement.get(mediaElement)?.stop();
      mediaElement.removeAttribute("src");
      mediaElement.load();
    }
    closeSharedAudioContext();
  }

  /**
   * Gives each original of a moment its media element, puts the videos in their cells and sets how it all sounds.
   *
   * @returns The originals that can play, each with its element.
   */
  #setUpMomentMediaElements(
    montageMoment: MontageMoment,
    videoCells: readonly StageCell[],
    playbackState: MontagePlaybackState,
  ): LoadedOriginal[] {
    const videoElementByOriginal = this.#assignVideoElements(montageMoment.videos);
    const audioElementByOriginal = this.#assignAudioElements(montageMoment.sounds);
    for (const videoElement of this.#videoElements) videoElement.style.visibility = "hidden";
    montageMoment.videos.forEach((video, videoIndex) => {
      const videoElement = videoElementByOriginal.get(video);
      const videoCell = videoCells[videoIndex];
      if (videoElement && videoCell && !this.getOriginalProblem(video.sourceId)) showInCell(videoElement, videoCell);
    });
    return [...videoElementByOriginal, ...audioElementByOriginal]
      .filter(([runningOriginal]) => !this.getOriginalProblem(runningOriginal.sourceId))
      .map(([runningOriginal, mediaElement]) => ({
        runningOriginal,
        mediaElement,
        isNewInElement: this.#load(mediaElement, runningOriginal.sourceId, playbackState),
      }));
  }

  /**
   * Cues the originals of the next shot and starts them on time.
   *
   * @returns The elements that are used for it.
   */
  #prepareMoment(
    upcomingMoment: UpcomingMontageMoment,
    playedElements: ReadonlySet<HTMLMediaElement>,
    playbackState: MontagePlaybackState,
    nowMonotonicMs: MonotonicMs,
  ): Set<HTMLMediaElement> {
    const untilSeconds = upcomingMoment.untilDurationMs / SECOND_DURATION_MS;
    const upcomingOriginals = this.#cueUpcomingMoment(upcomingMoment, playedElements, playbackState, nowMonotonicMs);
    for (const { cuedMedia, cueSeconds } of upcomingOriginals)
      cuedMedia.update({
        mediaSeconds: cueSeconds - untilSeconds,
        playbackRate: playbackState.playbackRate,
        nowMonotonicMs,
      });
    return new Set(upcomingOriginals.map(({ cuedMedia }) => cuedMedia.mediaElement));
  }

  /**
   * Loads the originals of the next shot into elements that are free and cues each at its place, unless it waits there
   * already. An original that runs on into that shot is left out: it keeps its element.
   *
   * @returns The originals cued, each with the point in its file where the shot begins, in seconds.
   */
  #cueUpcomingMoment(
    { montageMoment, untilDurationMs }: UpcomingMontageMoment,
    playedElements: ReadonlySet<HTMLMediaElement>,
    playbackState: MontagePlaybackState,
    nowMonotonicMs: MonotonicMs,
  ): { cuedMedia: CuedMedia<HTMLMediaElement>; cueSeconds: number }[] {
    const untilSeconds = untilDurationMs / SECOND_DURATION_MS;
    const isPlayedOn = ({ sourceId, atMediaMs }: RunningOriginal) =>
      [...playedElements].some(
        (mediaElement) =>
          mediaElement.dataset.sourceId === sourceId &&
          Math.abs(mediaElement.currentTime + untilSeconds - atMediaMs / SECOND_DURATION_MS) <= RUNS_ON_SECONDS,
      );
    const isNeeded = (upcomingOriginal: RunningOriginal) =>
      !isPlayedOn(upcomingOriginal) && !this.getOriginalProblem(upcomingOriginal.sourceId);
    const upcomingElements = [
      ...this.#assignVideoElements(montageMoment.videos.filter(isNeeded), playedElements),
      ...this.#assignAudioElements(montageMoment.sounds.filter(isNeeded), playedElements),
    ];
    return upcomingElements.map(([upcomingOriginal, mediaElement]) => {
      const cuedMedia = this.#cuedMediaByElement.get(mediaElement)!;
      const isNewInElement = this.#load(mediaElement, upcomingOriginal.sourceId, playbackState);
      const cueSeconds = upcomingOriginal.atMediaMs / SECOND_DURATION_MS;
      if (isNewInElement || cuedMedia.needsCueAt(cueSeconds)) cuedMedia.cueAt(cueSeconds, nowMonotonicMs);
      return { cuedMedia, cueSeconds };
    });
  }

  #assignVideoElements(videos: readonly RunningOriginal[], takenElements?: ReadonlySet<HTMLMediaElement>) {
    return assignElements(this.#videoElements, videos, () => this.#createVideoElement(), takenElements);
  }

  #assignAudioElements(sounds: readonly RunningOriginal[], takenElements?: ReadonlySet<HTMLMediaElement>) {
    const createAudioElement = () => this.#addMediaElement(this.#stageElement.ownerDocument.createElement("audio"));
    return assignElements(this.#audioElements, sounds, createAudioElement, takenElements);
  }

  #createVideoElement(): HTMLVideoElement {
    const videoElement = this.#addMediaElement(this.#stageElement.ownerDocument.createElement("video"));
    videoElement.playsInline = true;
    videoElement.tabIndex = -1;
    // The player decides where the video is placed; it is not a matter of look: cells in percent of the stage.
    Object.assign(videoElement.style, { position: "absolute", objectFit: "contain", visibility: "hidden" });
    return videoElement;
  }

  /** Makes a new media element ready for an original and puts it on the stage. */
  #addMediaElement<MediaElement extends HTMLMediaElement>(mediaElement: MediaElement): MediaElement {
    mediaElement.preload = "auto";
    // Needed for the volume routing (`applyVolume`): Web Audio stays silent for media loaded without it.
    mediaElement.crossOrigin = "anonymous";
    mediaElement.addEventListener("error", () => {
      const sourceId = mediaElement.dataset.sourceId;
      if (!sourceId || this.#unplayableOriginalSourceIds.has(sourceId)) return;
      this.#unplayableOriginalSourceIds.add(sourceId);
      this.#onUnplayable(sourceId);
    });
    this.#cuedMediaByElement.set(mediaElement, new CuedMedia<HTMLMediaElement>(mediaElement, this.#startLatency));
    this.#stageElement.append(mediaElement);
    return mediaElement;
  }

  /**
   * Loads an original into an element, unless it is there already, and sets how it sounds.
   *
   * @returns Whether it was not there yet.
   */
  #load(mediaElement: HTMLMediaElement, sourceId: string, playbackState: MontagePlaybackState): boolean {
    const isNewInElement = mediaElement.dataset.sourceId !== sourceId;
    if (isNewInElement) {
      this.#cuedMediaByElement.get(mediaElement)!.stop();
      mediaElement.dataset.sourceId = sourceId;
      mediaElement.src = this.#originals.mediaAddressBySourceId[sourceId]!;
    }
    applyVolume(mediaElement, this.#originals.appliedVolumeBySourceId[sourceId] ?? null);
    const audioTrackIndex = this.#originals.audioTrackIndexBySourceId[sourceId];
    const isAudible =
      playbackState.audibleAudioTrackIndices === null ||
      (audioTrackIndex !== undefined && playbackState.audibleAudioTrackIndices.has(audioTrackIndex));
    setListeningGain(mediaElement, isAudible && !playbackState.isMuted ? playbackState.volume : 0);
    return isNewInElement;
  }
}

/** Shows a video in its cell of the stage. */
function showInCell(videoElement: HTMLVideoElement, videoCell: StageCell): void {
  Object.assign(videoElement.style, {
    visibility: "visible",
    left: `${videoCell.leftPercent}%`,
    top: `${videoCell.topPercent}%`,
    width: `${videoCell.widthPercent}%`,
    height: `${videoCell.heightPercent}%`,
  });
}

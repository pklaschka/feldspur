/**
 * The media elements of the montage player: the originals themselves, kept in step with the player's
 * playhead. The `<video>` elements (one per cell) and `<audio>` elements are reused; which original runs in which of
 * them follows from the moment of the montage (`montageMoment.ts`).
 */
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import type { AppliedVolume } from "@feldspur/core/volume";
import { MAX_TILES } from "@feldspur/media/layout";
import { applyVolume, closeSharedAudioContext, setListeningGain } from "../../../../platform/volume/index.ts";
import type { MontageMoment, RunningOriginal } from "./montageMoment.ts";

/**
 * From this distance between the playhead and a playing original on, the original is set anew; in seconds at normal
 * speed. Below it the original runs on by itself, which sounds better than constant correcting.
 */
const PLAYING_DRIFT_SECONDS = 0.3;
/**
 * An original is set at most this far ahead of the playhead for the time the jump itself takes, in ms; a jump that takes
 * longer (a drive waking up) says nothing about the next one.
 */
const MAX_SEEK_LEAD_DURATION_MS = toMilliseconds({ seconds: 2 });
/** While paused the picture shall be the one at the playhead: about one frame of tolerance, in seconds. */
const PAUSED_DRIFT_SECONDS = 0.04;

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

/** Why an original shows no picture and gives no sound, each with the notice in its cell, by the name of its file. */
export const ORIGINAL_PROBLEMS = {
  /** The file is not at its place (the room said so with `load`). */
  missing: (fileName) => `Original fehlt: ${fileName}`,
  /** The file is there, but the media element reported an error. */
  unplayable: (fileName) => `${fileName} lässt sich nicht abspielen`,
} as const satisfies Record<string, (fileName: string) => string>;
/** Why an original shows no picture and gives no sound (`ORIGINAL_PROBLEMS`). */
export type OriginalProblem = keyof typeof ORIGINAL_PROBLEMS;

/** A cell of the stage, in percent of its width and height. */
export interface StageCell {
  leftPercent: number;
  topPercent: number;
  widthPercent: number;
  heightPercent: number;
}

/**
 * The originals as media elements inside the stage. `playMoment` brings them to a moment of the montage; an original
 * that cannot play is reported once and from then on left out.
 */
export class MontageMediaElements {
  readonly #originals: MontageOriginals;
  readonly #onUnplayable: (sourceId: string) => void;
  readonly #videoElements: HTMLVideoElement[];
  readonly #stageElement: HTMLElement;
  /** As many as audio sources have sounded at once so far: a session with one recorder needs one, not a reserve. */
  readonly #audioElements: HTMLAudioElement[] = [];
  readonly #unplayableOriginalSourceIds = new Set<string>();
  /** How long the last jump within each media element took, in ms. */
  readonly #seekDurationMsByElement = new WeakMap<HTMLMediaElement, number>();

  /**
   * @param stageElement The stage; the elements are appended to it, the videos placed in percent of its size.
   * @param onUnplayable Called once per original whose media element reports an error.
   */
  constructor(stageElement: HTMLElement, originals: MontageOriginals, onUnplayable: (sourceId: string) => void) {
    this.#stageElement = stageElement;
    this.#originals = originals;
    this.#onUnplayable = onUnplayable;
    const frameDocument = stageElement.ownerDocument;
    this.#videoElements = Array.from({ length: MAX_TILES }, () => {
      const videoElement = this.#addMediaElement(stageElement, frameDocument.createElement("video"));
      videoElement.playsInline = true;
      videoElement.tabIndex = -1;
      // Where the video stands is the player's doing, not a matter of look: cells in percent of the stage.
      Object.assign(videoElement.style, { position: "absolute", objectFit: "contain", visibility: "hidden" });
      return videoElement;
    });
  }

  /** Makes a new media element ready for an original and puts it on the stage. */
  #addMediaElement<MediaElement extends HTMLMediaElement>(
    stageElement: HTMLElement,
    mediaElement: MediaElement,
  ): MediaElement {
    mediaElement.preload = "auto";
    // Needed for the volume routing (`applyVolume`): Web Audio stays silent for media loaded without it.
    mediaElement.crossOrigin = "anonymous";
    mediaElement.addEventListener("error", () => {
      const sourceId = mediaElement.dataset.sourceId;
      if (!sourceId || this.#unplayableOriginalSourceIds.has(sourceId)) return;
      this.#unplayableOriginalSourceIds.add(sourceId);
      this.#onUnplayable(sourceId);
    });
    let seekStartedAtMs = 0;
    mediaElement.addEventListener("seeking", () => (seekStartedAtMs = performance.now()));
    mediaElement.addEventListener("seeked", () =>
      this.#seekDurationMsByElement.set(mediaElement, performance.now() - seekStartedAtMs),
    );
    stageElement.append(mediaElement);
    return mediaElement;
  }

  /** Why an original cannot run; `null`: nothing known against it. */
  getOriginalProblem(sourceId: string): OriginalProblem | null {
    if (this.#originals.missingOriginalSourceIds.has(sourceId) || !this.#originals.mediaAddressBySourceId[sourceId])
      return "missing";
    return this.#unplayableOriginalSourceIds.has(sourceId) ? "unplayable" : null;
  }

  /**
   * Lets picture and sound be those of a moment of the montage, running or standing as `playbackState` says.
   *
   * @param videoCells The cell of each video of `montageMoment.videos`, in the same order.
   */
  playMoment(
    montageMoment: MontageMoment,
    videoCells: readonly StageCell[],
    playbackState: MontagePlaybackState,
  ): void {
    const videoElementByOriginal = assignElements(this.#videoElements, montageMoment.videos);
    for (const videoElement of this.#videoElements) videoElement.style.visibility = "hidden";
    montageMoment.videos.forEach((video, videoIndex) => {
      const videoElement = videoElementByOriginal.get(video);
      const videoCell = videoCells[videoIndex];
      if (!videoElement || !videoCell || this.getOriginalProblem(video.sourceId)) return;
      Object.assign(videoElement.style, {
        visibility: "visible",
        left: `${videoCell.leftPercent}%`,
        top: `${videoCell.topPercent}%`,
        width: `${videoCell.widthPercent}%`,
        height: `${videoCell.heightPercent}%`,
      });
    });
    this.#playOriginals(this.#videoElements, videoElementByOriginal, playbackState);
    while (this.#audioElements.length < montageMoment.sounds.length)
      this.#audioElements.push(
        this.#addMediaElement(this.#stageElement, this.#stageElement.ownerDocument.createElement("audio")),
      );
    this.#playOriginals(this.#audioElements, assignElements(this.#audioElements, montageMoment.sounds), playbackState);
  }

  /**
   * Lets go of the originals as the page goes away: what they have loaded and decoded is given back at once instead of
   * whenever Chromium tidies up. Nothing can be played afterwards.
   */
  release(): void {
    for (const mediaElement of [...this.#videoElements, ...this.#audioElements]) {
      delete mediaElement.dataset.sourceId;
      mediaElement.pause();
      mediaElement.removeAttribute("src");
      mediaElement.load();
    }
    closeSharedAudioContext();
  }

  #playOriginals(
    mediaElements: readonly HTMLMediaElement[],
    mediaElementByOriginal: ReadonlyMap<RunningOriginal, HTMLMediaElement>,
    playbackState: MontagePlaybackState,
  ): void {
    const runningElements = new Set<HTMLMediaElement>();
    for (const [runningOriginal, mediaElement] of mediaElementByOriginal) {
      if (this.getOriginalProblem(runningOriginal.sourceId)) continue;
      runningElements.add(mediaElement);
      this.#playOriginal(mediaElement, runningOriginal, playbackState);
    }
    for (const mediaElement of mediaElements)
      if (!runningElements.has(mediaElement) && !mediaElement.paused) mediaElement.pause();
  }

  #playOriginal(
    mediaElement: HTMLMediaElement,
    runningOriginal: RunningOriginal,
    playbackState: MontagePlaybackState,
  ): void {
    const { sourceId } = runningOriginal;
    if (mediaElement.dataset.sourceId !== sourceId) {
      mediaElement.dataset.sourceId = sourceId;
      mediaElement.src = this.#originals.mediaAddressBySourceId[sourceId]!;
    }
    applyVolume(mediaElement, this.#originals.appliedVolumeBySourceId[sourceId] ?? null);
    setListeningGain(mediaElement, playbackState.volume);
    const audioTrackIndex = this.#originals.audioTrackIndexBySourceId[sourceId];
    const isAudible =
      playbackState.audibleAudioTrackIndices === null ||
      (audioTrackIndex !== undefined && playbackState.audibleAudioTrackIndices.has(audioTrackIndex));
    mediaElement.muted = playbackState.isMuted || !isAudible;
    mediaElement.playbackRate = playbackState.playbackRate;
    this.#bringToPlayhead(mediaElement, runningOriginal.atMediaMs / SECOND_DURATION_MS, playbackState);
    // At its end it stands still until the next shot: `play()` would start the file from its beginning. An original
    // that refuses to play stays silent; its `error` event says so where there is a reason.
    if (playbackState.isPlaying && mediaElement.paused && !mediaElement.ended)
      void mediaElement.play().catch(() => undefined);
    if (!playbackState.isPlaying && !mediaElement.paused) mediaElement.pause();
  }

  /**
   * Sets an original to `wantedSeconds` if it is too far from there. While playing, the playhead does not wait for the
   * jump: a large file on a slow drive would be behind again when it arrives, and one jump would follow the other. So a
   * jump under way is let through, and the next one aims ahead by as long as the last one took.
   */
  #bringToPlayhead(
    mediaElement: HTMLMediaElement,
    wantedSeconds: number,
    { isPlaying, playbackRate }: MontagePlaybackState,
  ): void {
    if (isPlaying && mediaElement.seeking) return;
    const toleratedDriftSeconds = isPlaying ? PLAYING_DRIFT_SECONDS * Math.max(1, playbackRate) : PAUSED_DRIFT_SECONDS;
    if (Math.abs(mediaElement.currentTime - wantedSeconds) <= toleratedDriftSeconds) return;
    const seekDurationMs = this.#seekDurationMsByElement.get(mediaElement) ?? 0;
    const leadSeconds = isPlaying
      ? (Math.min(MAX_SEEK_LEAD_DURATION_MS, seekDurationMs) / SECOND_DURATION_MS) * playbackRate
      : 0;
    mediaElement.currentTime = wantedSeconds + leadSeconds;
  }
}

/**
 * Gives each running original a media element: the one that plays it already, else a free one. So an original that
 * runs on from one shot to the next is not loaded anew.
 */
function assignElements<MediaElement extends HTMLMediaElement>(
  mediaElements: readonly MediaElement[],
  runningOriginals: readonly RunningOriginal[],
): Map<RunningOriginal, MediaElement> {
  const mediaElementByOriginal = new Map<RunningOriginal, MediaElement>();
  const freeElements = new Set(mediaElements);
  for (const runningOriginal of runningOriginals) {
    const playingElement = [...freeElements].find(
      (mediaElement) => mediaElement.dataset.sourceId === runningOriginal.sourceId,
    );
    if (!playingElement) continue;
    mediaElementByOriginal.set(runningOriginal, playingElement);
    freeElements.delete(playingElement);
  }
  for (const runningOriginal of runningOriginals) {
    if (mediaElementByOriginal.has(runningOriginal)) continue;
    const [freeElement] = freeElements;
    if (!freeElement) break;
    mediaElementByOriginal.set(runningOriginal, freeElement);
    freeElements.delete(freeElement);
  }
  return mediaElementByOriginal;
}

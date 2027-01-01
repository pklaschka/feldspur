/**
 * The playback behind `RecordingPlayer` (`recordingPlayer.ts`): one `<video>` or `<audio>` element plays the open
 * recording, and where another recording's sound is chosen (“Ton hören von”), an `AudioSourcePlayer` runs along with
 * it: both start together after a short warm-up. The own sound alone starts at once. No React in here;
 * `useRecordingPlayer` makes one per open recording. Tested in
 * `apps/desktop/test/renderer/rooms/transcription/recording/room-transcription-recording-player.test.ts`.
 */
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import { getPlainDateTimeMsAtMediaMs, isRecordingCovering, type PlayableRecording } from "../../../model/index.ts";
import { AudioSourcePlayer, type PicturePosition } from "./audioSourcePlayer.ts";
import type { RecordingMediaPlayerOptions, RecordingPlayerSession } from "./recordingMediaPlayerOptions.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import type { RecordingPlayerSnapshot, RecordingPlayerStatus } from "../model/index.ts";

/** How far resuming goes back first, so the last words before the pause are heard again. */
const RESUME_BACK_DURATION_MS = toMilliseconds({ seconds: 1 });

/**
 * How often the media element is looked at while the window draws nothing (minimized or covered): another recording's
 * sound is kept in step all the same.
 */
const HIDDEN_WINDOW_UPDATE_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/**
 * `HTMLMediaElement.readyState` from which a media element knows its length and can be sought (`HAVE_METADATA`);
 * written out, since the constant is missing where there is no real media element (tests).
 */
const READY_STATE_WITH_METADATA = 1;

/**
 * The player of one open recording. It stays at the point it was created with until it is sent elsewhere; a point asked
 * for before the media element is ready is kept and applied once it is. `updateSession` passes it every new view of the
 * session. `dispose` stops everything and lets go of the media element, and leaves the player usable, so a component
 * may attach again after it. Its members are bound: `player.subscribe` can be handed on as it is.
 */
export class RecordingMediaPlayer implements RecordingPlayer {
  readonly #options: RecordingMediaPlayerOptions;
  readonly #listeners = new Set<() => void>();
  readonly #audioSourcePlayer: AudioSourcePlayer;
  #session: RecordingPlayerSession;
  #mediaElement: HTMLMediaElement | null = null;
  #mediaListening: AbortController | null = null;
  #mediaStatus: RecordingPlayerStatus = "loading";
  /** Length the media element itself reports, in ms; 0 until it has. */
  #mediaDurationMs = 0;
  #positionMediaMs: number;
  /** Where the playback was last sent to; `listeningStartMediaMs` of the snapshot. */
  #listeningStartMediaMs: number;
  /**
   * Where the playback was before it stepped back on resuming; `null` once it is back there or was sent elsewhere.
   */
  #resumedAtMediaMs: number | null = null;
  #isPlaying = false;
  #playbackRate: number;
  #audioSourceId: string;
  /** The other recording whose player reported that it cannot play; its sound counts as not there. */
  #failedAudioSourceId: string | null = null;
  #animationFrameId = 0;
  #hiddenWindowTimer: ReturnType<typeof setTimeout> | undefined;
  #snapshot: RecordingPlayerSnapshot;

  constructor(options: RecordingMediaPlayerOptions) {
    this.#options = options;
    this.#audioSourcePlayer = new AudioSourcePlayer({
      createAudioSourceSound: options.createAudioSourceSound,
      applyVolume: options.applyVolume,
      releaseVolume: options.releaseVolume,
      // A sound that cannot play (its original is missing) gives way to the own sound.
      onFailed: (sourceId) => {
        this.#failedAudioSourceId = sourceId;
        this.#refresh();
      },
    });
    this.#session = options.session;
    this.#positionMediaMs = options.positionMediaMs;
    this.#listeningStartMediaMs = options.positionMediaMs;
    this.#playbackRate = options.playbackRate;
    this.#audioSourceId = options.audioSourceId;
    this.#snapshot = this.#buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getSnapshot = (): RecordingPlayerSnapshot => this.#snapshot;

  attach = (mediaElement: HTMLMediaElement | null): void => {
    if (mediaElement === this.#mediaElement) return;
    this.#detach();
    if (mediaElement) {
      this.#mediaElement = mediaElement;
      this.#listenToMediaElement(mediaElement);
      this.#options.applyVolume(mediaElement, this.#session.appliedVolume);
      if (mediaElement.error) this.#mediaStatus = "unplayable";
      else if (mediaElement.readyState >= READY_STATE_WITH_METADATA) this.#prepareLoadedMediaElement(mediaElement);
    }
    this.#refresh();
  };

  play = (): void => {
    const mediaElement = this.#mediaElement;
    if (!mediaElement || this.#snapshot.status !== "ready" || this.#isPlaying) return;
    // At the end of the file there is nothing left to play: it starts a moment before it.
    if (this.#positionMediaMs >= this.#getRecordingDurationMs())
      this.#moveTo(this.#getRecordingDurationMs() - RESUME_BACK_DURATION_MS);
    this.#isPlaying = true;
    this.#startMediaElement(mediaElement);
    this.#scheduleFollowing();
    this.#refresh();
  };

  pause = (): void => {
    if (!this.#isPlaying) return;
    this.#stopPlaying();
    this.#refresh();
  };

  togglePlayback = (): void => {
    if (this.#isPlaying) return this.pause();
    if (this.#snapshot.status !== "ready") return;
    // Before the end of the file only: `play` itself steps back from the end.
    if (this.#positionMediaMs < this.#getRecordingDurationMs()) {
      this.#resumedAtMediaMs = this.#positionMediaMs;
      this.#moveTo(this.#positionMediaMs - RESUME_BACK_DURATION_MS);
    }
    this.play();
  };

  seek = (positionMediaMs: number): void => {
    this.#listeningStartMediaMs = this.#clampToRecording(positionMediaMs);
    this.#resumedAtMediaMs = null;
    this.#moveTo(positionMediaMs);
  };

  skip = (deltaDurationMs: number): void => this.seek(this.#positionMediaMs + deltaDurationMs);

  setPlaybackRate = (playbackRate: number): void => {
    this.#playbackRate = playbackRate;
    if (this.#mediaElement) this.#mediaElement.playbackRate = playbackRate;
    // The warm-up would start both at the tempo it began with.
    if (this.#audioSourcePlayer.isWarmingUp) this.#startAgain();
    this.#refresh();
  };

  setAudioSource = (audioSourceId: string): void => {
    const isCandidate = this.#session.audioSourceCandidates.some((recording) => recording.sourceId === audioSourceId);
    this.#audioSourceId = isCandidate ? audioSourceId : this.#options.sourceId;
    this.#failedAudioSourceId = null;
    // The sound of the recording heard so far stops; while playing, picture and new sound start together.
    this.#audioSourcePlayer.stop();
    this.#startAgain();
    this.#refresh();
  };

  /** Takes what a new view of the session says: length, place on the time axis, volumes, whose sound can be chosen. */
  updateSession = (session: RecordingPlayerSession): void => {
    this.#session = session;
    if (session.isOriginalMissing) this.#stopPlaying();
    if (this.#mediaElement) this.#options.applyVolume(this.#mediaElement, session.appliedVolume);
    this.#audioSourcePlayer.applyVolumes(session.audioSourceCandidates);
    this.#positionMediaMs = this.#clampToRecording(this.#positionMediaMs);
    this.#refresh();
    this.#reportPosition();
  };

  reload = (): void => {
    if (!this.#mediaElement) return;
    this.#mediaStatus = "loading";
    this.#mediaElement.load();
    this.#refresh();
  };

  dispose = (): void => {
    this.#detach();
    this.#audioSourcePlayer.stop();
    this.#refresh();
  };

  /** Goes to a point. The step back on resuming only comes here: what was heard before the pause still counts. */
  #moveTo(positionMediaMs: number): void {
    this.#positionMediaMs = this.#clampToRecording(positionMediaMs);
    this.#listeningStartMediaMs = Math.min(this.#listeningStartMediaMs, this.#positionMediaMs);
    if (this.#mediaElement && this.#mediaStatus === "ready")
      this.#mediaElement.currentTime = this.#positionMediaMs / SECOND_DURATION_MS;
    this.#startAgain();
    this.#refresh();
  }

  /** While playing: restarts from the point where the media element was put, with the sound that is chosen now. */
  #startAgain(): void {
    if (this.#isPlaying && this.#mediaElement) this.#startMediaElement(this.#mediaElement);
  }

  /**
   * Starts the media element from its current point: together with another recording's sound if that recording runs
   * there, otherwise at once.
   */
  #startMediaElement(mediaElement: HTMLMediaElement): void {
    this.#audioSourcePlayer.pause();
    const audioSourceRecording = this.#findAudioSourceRecording();
    const picturePosition = this.#getPicturePosition();
    if (
      audioSourceRecording &&
      picturePosition &&
      isRecordingCovering(audioSourceRecording, picturePosition.positionPlainDateTimeMs)
    )
      this.#audioSourcePlayer.startWith(mediaElement, audioSourceRecording, picturePosition);
    else if (mediaElement.paused) this.#playMediaElement(mediaElement);
  }

  /**
   * A media element that refuses to play (the file went away meanwhile) leaves the playback paused. A start cut short
   * by a pause is no refusal: by the time it is reported, the media element may play again.
   */
  #playMediaElement(mediaElement: HTMLMediaElement): void {
    void mediaElement.play().catch((error: unknown) => {
      const wasCutShort = error instanceof DOMException && error.name === "AbortError";
      if (!wasCutShort && this.#mediaElement === mediaElement) this.pause();
    });
  }

  #getRecordingDurationMs(): number {
    return this.#session.recordingDurationMs ?? this.#mediaDurationMs;
  }

  /** A point kept inside the recording, in whole ms; while the length is not known yet, only kept from below 0. */
  #clampToRecording(mediaMs: number): number {
    const recordingDurationMs = this.#getRecordingDurationMs();
    return Math.round(Math.max(0, recordingDurationMs > 0 ? Math.min(recordingDurationMs, mediaMs) : mediaMs));
  }

  #getPositionPlainDateTimeMs(): number | null {
    return getPlainDateTimeMsAtMediaMs(this.#session, this.#positionMediaMs);
  }

  /**
   * Where the picture is, for another recording's sound; `null` without a place on the time axis. Read from the media
   * element itself: `#positionMediaMs` is rounded.
   */
  #getPicturePosition(): PicturePosition | null {
    const { startPlainDateTimeMs } = this.#session;
    if (startPlainDateTimeMs === null || !this.#mediaElement) return null;
    return {
      positionPlainDateTimeMs: startPlainDateTimeMs + this.#mediaElement.currentTime * SECOND_DURATION_MS,
      playbackRate: this.#playbackRate,
      nowMonotonicMs: performance.now(),
    };
  }

  /** The other recording whose sound is chosen and can play; `undefined` for the own sound. */
  #findAudioSourceRecording(): PlayableRecording | undefined {
    if (this.#audioSourceId === this.#options.sourceId || this.#audioSourceId === this.#failedAudioSourceId)
      return undefined;
    return this.#session.audioSourceCandidates.find((recording) => recording.sourceId === this.#audioSourceId);
  }

  #buildSnapshot(): RecordingPlayerSnapshot {
    const audioSourceRecording = this.#findAudioSourceRecording();
    const isOwnSoundChosen = this.#audioSourceId === this.#options.sourceId;
    return {
      sourceId: this.#options.sourceId,
      positionMediaMs: this.#positionMediaMs,
      listeningStartMediaMs: Math.min(this.#listeningStartMediaMs, this.#positionMediaMs),
      activeMediaMs: this.#resumedAtMediaMs ?? this.#positionMediaMs,
      recordingDurationMs: this.#getRecordingDurationMs(),
      isPlaying: this.#isPlaying,
      isWarmingUp: this.#audioSourcePlayer.isWarmingUp,
      playbackRate: this.#playbackRate,
      audioSourceId: this.#audioSourceId,
      isAudioSourceCovering:
        isOwnSoundChosen ||
        (audioSourceRecording !== undefined &&
          isRecordingCovering(audioSourceRecording, this.#getPositionPlainDateTimeMs())),
      status: this.#session.isOriginalMissing ? "missing" : this.#mediaStatus,
    };
  }

  /** Takes over what changed: a new snapshot if anything in it differs, the sounds, and word to whoever listens. */
  #refresh(): void {
    if (this.#resumedAtMediaMs !== null && this.#positionMediaMs >= this.#resumedAtMediaMs)
      this.#resumedAtMediaMs = null;
    const nextSnapshot = this.#buildSnapshot();
    const hasChanged = (Object.keys(nextSnapshot) as (keyof RecordingPlayerSnapshot)[]).some(
      (key) => nextSnapshot[key] !== this.#snapshot[key],
    );
    const hasMoved = nextSnapshot.positionMediaMs !== this.#snapshot.positionMediaMs;
    if (hasChanged) this.#snapshot = nextSnapshot;
    this.#syncAudioSourceSound();
    if (hasMoved) this.#reportPosition();
    if (hasChanged) for (const listener of this.#listeners) listener();
  }

  #reportPosition(): void {
    const positionPlainDateTimeMs = this.#getPositionPlainDateTimeMs();
    if (positionPlainDateTimeMs !== null) this.#options.reportPlainDateTimeMs(positionPlainDateTimeMs);
  }

  /** Keeps the other recording's sound in step with the picture, or silences it where it does not belong. */
  #syncAudioSourceSound(): void {
    const audioSourceRecording = this.#findAudioSourceRecording();
    const picturePosition = this.#getPicturePosition();
    if (!this.#audioSourcePlayer.isWarmingUp) {
      if (this.#isPlaying && audioSourceRecording && picturePosition)
        this.#audioSourcePlayer.update(audioSourceRecording, picturePosition);
      else this.#audioSourcePlayer.pause();
    }
    // The own sound is silent exactly while the other one is heard.
    if (this.#mediaElement)
      this.#mediaElement.muted = this.#audioSourceId !== this.#options.sourceId && this.#snapshot.isAudioSourceCovering;
  }

  #stopPlaying(): void {
    cancelAnimationFrame(this.#animationFrameId);
    clearTimeout(this.#hiddenWindowTimer);
    this.#audioSourcePlayer.pause();
    this.#isPlaying = false;
    this.#resumedAtMediaMs = null;
    if (this.#mediaElement && !this.#mediaElement.paused) this.#mediaElement.pause();
  }

  /** Looks at the media element again with the next frame, or after a while when the window draws none. */
  #scheduleFollowing(): void {
    cancelAnimationFrame(this.#animationFrameId);
    clearTimeout(this.#hiddenWindowTimer);
    this.#animationFrameId = requestAnimationFrame(this.#followMediaElement);
    this.#hiddenWindowTimer = setTimeout(this.#followMediaElement, HIDDEN_WINDOW_UPDATE_INTERVAL_DURATION_MS);
  }

  /**
   * Goes on with the warm-up, then reads the point from the media element once per frame while it plays; at the end of
   * the file the playback stops.
   */
  #followMediaElement = (): void => {
    const mediaElement = this.#mediaElement;
    if (!this.#isPlaying || !mediaElement) return;
    if (this.#audioSourcePlayer.isWarmingUp) {
      this.#audioSourcePlayer.updateWarmUp(performance.now());
      if (this.#audioSourcePlayer.isWarmingUp) return this.#scheduleFollowing();
      // The media element was not ready in time: it starts as soon as it can.
      if (mediaElement.paused && !mediaElement.ended) this.#playMediaElement(mediaElement);
    }
    const mediaMs = mediaElement.currentTime * SECOND_DURATION_MS;
    const recordingDurationMs = this.#getRecordingDurationMs();
    if (mediaElement.ended || (recordingDurationMs > 0 && mediaMs >= recordingDurationMs)) {
      this.#positionMediaMs = recordingDurationMs;
      this.#stopPlaying();
    } else {
      this.#positionMediaMs = this.#clampToRecording(mediaMs);
      this.#scheduleFollowing();
    }
    this.#refresh();
  };

  #listenToMediaElement(mediaElement: HTMLMediaElement): void {
    this.#mediaListening = new AbortController();
    const { signal } = this.#mediaListening;
    mediaElement.addEventListener("loadedmetadata", () => this.#prepareLoadedMediaElement(mediaElement), { signal });
    mediaElement.addEventListener("error", this.#giveUpMediaElement, { signal });
    mediaElement.addEventListener("pause", () => this.#followOutsidePause(mediaElement), { signal });
    mediaElement.addEventListener("ended", this.#standAtEnd, { signal });
  }

  /**
   * Paused from outside (a media key, the system): the player follows. Its own pause has cleared `#isPlaying`, and
   * during the warm-up the media element is meant to be paused. The media element reports a pause a moment late: if it
   * is playing again by then, the report is out of date.
   */
  #followOutsidePause(mediaElement: HTMLMediaElement): void {
    if (mediaElement.paused && !this.#audioSourcePlayer.isWarmingUp) this.pause();
  }

  /** The media element is ready: it goes to the point kept for it, with the tempo chosen. */
  #prepareLoadedMediaElement(mediaElement: HTMLMediaElement): void {
    this.#mediaStatus = "ready";
    if (Number.isFinite(mediaElement.duration))
      this.#mediaDurationMs = Math.round(mediaElement.duration * SECOND_DURATION_MS);
    this.#positionMediaMs = this.#clampToRecording(this.#positionMediaMs);
    mediaElement.currentTime = this.#positionMediaMs / SECOND_DURATION_MS;
    mediaElement.playbackRate = this.#playbackRate;
    this.#refresh();
  }

  #giveUpMediaElement = (): void => {
    this.#stopPlaying();
    this.#mediaStatus = "unplayable";
    this.#refresh();
  };

  #standAtEnd = (): void => {
    this.#stopPlaying();
    if (this.#getRecordingDurationMs() > 0) this.#positionMediaMs = this.#getRecordingDurationMs();
    this.#refresh();
  };

  #detach(): void {
    this.#stopPlaying();
    this.#mediaListening?.abort();
    this.#mediaListening = null;
    if (this.#mediaElement) this.#options.releaseVolume(this.#mediaElement);
    this.#mediaElement = null;
    this.#mediaStatus = "loading";
  }
}

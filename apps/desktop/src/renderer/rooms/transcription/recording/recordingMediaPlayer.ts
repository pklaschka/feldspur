/**
 * The playback behind `RecordingPlayer` (`recordingPlayer.ts`): one `<video>` or `<audio>` element plays the open
 * recording, and where another recording's sound is chosen (“Ton hören von”), an `AudioSourcePlayer` runs along with
 * it. No React in here; `useRecordingPlayer` makes one per open recording. Tested in
 * `apps/desktop/test/room-transcription-recording-player.test.ts`.
 */
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import type { PlayableRecording } from "../../../session/index.ts";
import { AudioSourcePlayer } from "./audioSourcePlayer.ts";
import { isRecordingCovering } from "./audioSources.ts";
import type { RecordingMediaPlayerOptions, RecordingPlayerSession } from "./recordingMediaPlayerOptions.ts";
import type { RecordingPlayer, RecordingPlayerSnapshot, RecordingPlayerStatus } from "./recordingPlayer.ts";

/** How far resuming goes back first, so the last words before the pause are heard again. */
const RESUME_BACK_DURATION_MS = toMilliseconds({ seconds: 1 });

/**
 * `HTMLMediaElement.readyState` from which a medium knows its length and can be sought (`HAVE_METADATA`); written
 * out, since the constant is missing where there is no real media element (tests).
 */
const READY_STATE_WITH_METADATA = 1;

/**
 * The player of one open recording. It stands at the point it was made with until it is sent elsewhere; a point asked
 * for before the medium is ready is kept and applied once it is. `updateSession` hands it every new view of the
 * session. `dispose` stops everything and lets go of the medium, and leaves the player usable, so a component may
 * attach again after it. Its members are bound: `player.subscribe` can be handed on as it is.
 */
export class RecordingMediaPlayer implements RecordingPlayer {
  readonly #options: RecordingMediaPlayerOptions;
  readonly #listeners = new Set<() => void>();
  readonly #audioSourcePlayer: AudioSourcePlayer;
  #session: RecordingPlayerSession;
  #mediaElement: HTMLMediaElement | null = null;
  #mediaListening: AbortController | null = null;
  #mediaStatus: RecordingPlayerStatus = "loading";
  /** Length the medium itself reports, in ms; 0 until it has. */
  #mediaDurationMs = 0;
  #positionMediaMs: number;
  /** Where the playback was last sent to; `listeningStartMediaMs` of the snapshot. */
  #listeningStartMediaMs: number;
  /** Where the playback stood before it stepped back on resuming; `null` once it is back there or was sent elsewhere. */
  #resumedAtMediaMs: number | null = null;
  #isPlaying = false;
  #playbackRate: number;
  #audioSourceId: string;
  /** The other recording whose player reported that it cannot play; its sound counts as not there. */
  #failedAudioSourceId: string | null = null;
  #animationFrameId = 0;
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
      this.#listenToMedium(mediaElement);
      this.#options.applyVolume(mediaElement, this.#session.appliedVolume);
      if (mediaElement.error) this.#mediaStatus = "unplayable";
      else if (mediaElement.readyState >= READY_STATE_WITH_METADATA) this.#takeUpMedium(mediaElement);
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
    // A medium that refuses to play (the file went away meanwhile) leaves the playback paused. Paused before it had
    // begun and played again at once, the first start is given up late and says nothing about the second.
    void mediaElement.play().catch((error: unknown) => {
      const isEarlierStart = isAbortError(error) && !mediaElement.paused;
      if (this.#mediaElement === mediaElement && !isEarlierStart) this.pause();
    });
    cancelAnimationFrame(this.#animationFrameId);
    this.#animationFrameId = requestAnimationFrame(this.#followMedium);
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
    this.#audioSourcePlayer.setPlaybackRate(playbackRate);
    this.#refresh();
  };

  setAudioSource = (audioSourceId: string): void => {
    const isCandidate = this.#session.audioSourceCandidates.some((recording) => recording.sourceId === audioSourceId);
    this.#audioSourceId = isCandidate ? audioSourceId : this.#options.sourceId;
    this.#failedAudioSourceId = null;
    // The sound of the recording heard so far stops; the refresh starts the new one.
    this.#audioSourcePlayer.stop();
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
    this.#refresh();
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
    const { startPlainDateTimeMs } = this.#session;
    return startPlainDateTimeMs === null ? null : startPlainDateTimeMs + this.#positionMediaMs;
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

  /** Brings the other recording's sound in step with the point, or stops it where it does not belong. */
  #syncAudioSourceSound(): void {
    const audioSourceRecording = this.#findAudioSourceRecording();
    const positionPlainDateTimeMs = this.#getPositionPlainDateTimeMs();
    if (!this.#isPlaying || !audioSourceRecording || positionPlainDateTimeMs === null) this.#audioSourcePlayer.stop();
    else this.#audioSourcePlayer.follow(audioSourceRecording, positionPlainDateTimeMs, this.#playbackRate);
    // The own sound is silent exactly while the other one is heard.
    if (this.#mediaElement)
      this.#mediaElement.muted = this.#audioSourceId !== this.#options.sourceId && this.#snapshot.isAudioSourceCovering;
  }

  #stopPlaying(): void {
    cancelAnimationFrame(this.#animationFrameId);
    this.#isPlaying = false;
    this.#resumedAtMediaMs = null;
    if (this.#mediaElement && !this.#mediaElement.paused) this.#mediaElement.pause();
  }

  /** Reads the point from the medium once per frame while it plays; at the end of the file the playback stops. */
  #followMedium = (): void => {
    const mediaElement = this.#mediaElement;
    if (!this.#isPlaying || !mediaElement) return;
    const mediaMs = mediaElement.currentTime * SECOND_DURATION_MS;
    const recordingDurationMs = this.#getRecordingDurationMs();
    if (mediaElement.ended || (recordingDurationMs > 0 && mediaMs >= recordingDurationMs)) {
      this.#positionMediaMs = recordingDurationMs;
      this.#stopPlaying();
    } else {
      this.#positionMediaMs = this.#clampToRecording(mediaMs);
      this.#animationFrameId = requestAnimationFrame(this.#followMedium);
    }
    this.#refresh();
  };

  #listenToMedium(mediaElement: HTMLMediaElement): void {
    this.#mediaListening = new AbortController();
    const { signal } = this.#mediaListening;
    mediaElement.addEventListener("loadedmetadata", () => this.#takeUpMedium(mediaElement), { signal });
    mediaElement.addEventListener("error", this.#giveUpMedium, { signal });
    mediaElement.addEventListener("pause", () => this.#followPauseOf(mediaElement), { signal });
    mediaElement.addEventListener("ended", this.#standAtEnd, { signal });
  }

  /**
   * Paused from outside (a media key, the system): the player follows. The medium reports a pause a moment late; if it
   * plays again by then (F4 pressed twice in quick succession), the report is about the pause before and counts no more.
   */
  #followPauseOf(mediaElement: HTMLMediaElement): void {
    if (mediaElement.paused) this.pause();
  }

  /** The medium is ready: it goes to the point kept for it, with the tempo chosen. */
  #takeUpMedium(mediaElement: HTMLMediaElement): void {
    this.#mediaStatus = "ready";
    if (Number.isFinite(mediaElement.duration))
      this.#mediaDurationMs = Math.round(mediaElement.duration * SECOND_DURATION_MS);
    this.#positionMediaMs = this.#clampToRecording(this.#positionMediaMs);
    mediaElement.currentTime = this.#positionMediaMs / SECOND_DURATION_MS;
    mediaElement.playbackRate = this.#playbackRate;
    this.#refresh();
  }

  #giveUpMedium = (): void => {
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

/** Whether a start was given up because the medium was paused or loaded anew, not because it cannot play. */
function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

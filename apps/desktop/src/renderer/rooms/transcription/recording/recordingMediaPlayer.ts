/**
 * The playback behind `RecordingPlayer` (`recordingPlayer.ts`): one `<video>` or `<audio>` element plays the open
 * recording, and where another recording's sound is chosen (“Ton hören von”), a second player runs along with it,
 * kept in step as the time axis keeps its sounds (`syncSounds`). No React in here; `useRecordingPlayer` makes one
 * per open recording. Tested in `apps/desktop/test/room-transcription-recording-player.test.ts`.
 */
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import type { AppliedVolume } from "@feldspur/core/volume";
import { stopSounds, syncSounds, type PlayableRecording } from "../../../session/index.ts";
import { isRecordingCovering } from "./heardSources.ts";
import type { RecordingPlayer, RecordingPlayerSnapshot, RecordingPlayerStatus } from "./recordingPlayer.ts";

/** How far resuming goes back first, so the last words before the pause are heard again. */
export const RESUME_BACK_DURATION_MS = 1000;

/**
 * `HTMLMediaElement.readyState` from which a medium knows its length and can be sought (`HAVE_METADATA`); written
 * out, since the constant is missing where there is no real media element (tests).
 */
const READY_STATE_WITH_METADATA = 1;

/** What the player needs to know of the session; handed anew whenever the session's view changes. */
export interface RecordingPlayerSession {
  /** Length of the open recording in ms; `null` while only the file itself can tell. */
  durationMs: number | null;
  /** Where the open recording starts on the time axis; `null` without a place there. */
  startPlainDateTimeMs: number | null;
  /** The original file is not at its place: nothing can play. */
  isOriginalMissing: boolean;
  /** What is done to the open recording's own sound; `null`: it sounds as in the file. */
  appliedVolume: AppliedVolume | null;
  /** The other recordings whose sound can be chosen (`getHeardSourceCandidates`). */
  heardSourceCandidates: readonly PlayableRecording[];
}

/** What the player needs of the second player that lends another recording's sound. */
export type HeardSound = Pick<
  HTMLMediaElement,
  "currentTime" | "paused" | "play" | "pause" | "removeAttribute" | "load" | "playbackRate" | "addEventListener"
>;

/** What a `RecordingMediaPlayer` is made from. */
export interface RecordingMediaPlayerOptions {
  sourceId: string;
  session: RecordingPlayerSession;
  /** Where the playback starts, in ms from the start of the file. */
  positionMediaMs: number;
  /** The tempo it starts with. */
  playbackRate: number;
  /** Whose sound is heard at the start; the recording's own id for its own. */
  heardSourceId: string;
  /** Makes the player for another recording's sound, loaded and with its volume applied. */
  createHeardSound: (recording: PlayableRecording) => HeardSound;
  /** Lets a player sound with the volume that applies to it (`applyVolume` of `platform`). */
  applyVolume: (player: HTMLMediaElement | HeardSound, appliedVolume: AppliedVolume | null) => void;
  /** Takes a player out of the audio graph as it goes (`releaseVolume` of `platform`). */
  releaseVolume: (player: HTMLMediaElement | HeardSound) => void;
  /**
   * Told the moment on the time axis the playback stands at, at every change, for the shared playhead; not called
   * for a recording without a place there.
   */
  reportPlainDateTimeMs: (positionPlainDateTimeMs: number) => void;
}

/**
 * The player of one open recording. It stands at the point it was made with until it is sent elsewhere; a point asked
 * for before the medium is ready is kept and applied once it is. `updateSession` hands it every new view of the
 * session. `dispose` stops everything and lets go of the medium, and leaves the player usable, so a component may
 * attach again after it. Its members are bound: `player.subscribe` can be handed on as it is.
 */
export class RecordingMediaPlayer implements RecordingPlayer {
  readonly #options: RecordingMediaPlayerOptions;
  readonly #listeners = new Set<() => void>();
  readonly #heardSounds = new Map<string, HeardSound>();
  #session: RecordingPlayerSession;
  #mediaElement: HTMLMediaElement | null = null;
  #mediaListening: AbortController | null = null;
  #mediaStatus: RecordingPlayerStatus = "loading";
  /** Length the medium itself reports, in ms; 0 until it has. */
  #mediaDurationMs = 0;
  #positionMediaMs: number;
  #isPlaying = false;
  #playbackRate: number;
  #heardSourceId: string;
  /** The other recording whose player reported that it cannot play; its sound counts as not there. */
  #failedHeardSourceId: string | null = null;
  #frame = 0;
  #snapshot: RecordingPlayerSnapshot;

  constructor(options: RecordingMediaPlayerOptions) {
    this.#options = options;
    this.#session = options.session;
    this.#positionMediaMs = options.positionMediaMs;
    this.#playbackRate = options.playbackRate;
    this.#heardSourceId = options.heardSourceId;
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
    if (this.#positionMediaMs >= this.#getDurationMs()) this.seek(this.#getDurationMs() - RESUME_BACK_DURATION_MS);
    this.#isPlaying = true;
    // A medium that refuses to play (the file went away meanwhile) leaves the playback paused.
    void mediaElement.play().catch(() => {
      if (this.#mediaElement === mediaElement) this.pause();
    });
    cancelAnimationFrame(this.#frame);
    this.#frame = requestAnimationFrame(this.#followMedium);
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
    if (this.#positionMediaMs < this.#getDurationMs()) this.seek(this.#positionMediaMs - RESUME_BACK_DURATION_MS);
    this.play();
  };

  seek = (positionMediaMs: number): void => {
    this.#positionMediaMs = this.#clampToRecording(positionMediaMs);
    if (this.#mediaElement && this.#mediaStatus === "ready")
      this.#mediaElement.currentTime = this.#positionMediaMs / SECOND_DURATION_MS;
    this.#refresh();
  };

  skip = (deltaDurationMs: number): void => this.seek(this.#positionMediaMs + deltaDurationMs);

  setPlaybackRate = (playbackRate: number): void => {
    this.#playbackRate = playbackRate;
    if (this.#mediaElement) this.#mediaElement.playbackRate = playbackRate;
    for (const heardSound of this.#heardSounds.values()) heardSound.playbackRate = playbackRate;
    this.#refresh();
  };

  setHeardSource = (heardSourceId: string): void => {
    const isCandidate = this.#session.heardSourceCandidates.some((recording) => recording.sourceId === heardSourceId);
    this.#heardSourceId = isCandidate ? heardSourceId : this.#options.sourceId;
    this.#failedHeardSourceId = null;
    // The sound of the recording heard so far stops; the refresh starts the new one.
    stopSounds(this.#heardSounds, this.#options.releaseVolume);
    this.#refresh();
  };

  /** Takes what a new view of the session says: length, place on the time axis, volumes, whose sound can be chosen. */
  updateSession = (session: RecordingPlayerSession): void => {
    this.#session = session;
    if (session.isOriginalMissing) this.#stopPlaying();
    if (this.#mediaElement) this.#options.applyVolume(this.#mediaElement, session.appliedVolume);
    for (const recording of session.heardSourceCandidates) {
      const heardSound = this.#heardSounds.get(recording.sourceId);
      if (heardSound) this.#options.applyVolume(heardSound, recording.appliedVolume);
    }
    this.#positionMediaMs = this.#clampToRecording(this.#positionMediaMs);
    this.#refresh();
    this.#reportPosition();
  };

  dispose = (): void => {
    this.#detach();
    stopSounds(this.#heardSounds, this.#options.releaseVolume);
    this.#refresh();
  };

  #getDurationMs(): number {
    return this.#session.durationMs ?? this.#mediaDurationMs;
  }

  /** A point kept inside the recording, in whole ms; while the length is not known yet, only kept from below 0. */
  #clampToRecording(mediaMs: number): number {
    const durationMs = this.#getDurationMs();
    return Math.round(Math.max(0, durationMs > 0 ? Math.min(durationMs, mediaMs) : mediaMs));
  }

  #getPositionPlainDateTimeMs(): number | null {
    const { startPlainDateTimeMs } = this.#session;
    return startPlainDateTimeMs === null ? null : startPlainDateTimeMs + this.#positionMediaMs;
  }

  /** The other recording whose sound is chosen and can play; `undefined` for the own sound. */
  #findHeardRecording(): PlayableRecording | undefined {
    if (this.#heardSourceId === this.#options.sourceId || this.#heardSourceId === this.#failedHeardSourceId)
      return undefined;
    return this.#session.heardSourceCandidates.find((recording) => recording.sourceId === this.#heardSourceId);
  }

  #buildSnapshot(): RecordingPlayerSnapshot {
    const heardRecording = this.#findHeardRecording();
    const isOwnSoundChosen = this.#heardSourceId === this.#options.sourceId;
    return {
      sourceId: this.#options.sourceId,
      positionMediaMs: this.#positionMediaMs,
      durationMs: this.#getDurationMs(),
      isPlaying: this.#isPlaying,
      playbackRate: this.#playbackRate,
      heardSourceId: this.#heardSourceId,
      isHeardSourceCovering:
        isOwnSoundChosen ||
        (heardRecording !== undefined && isRecordingCovering(heardRecording, this.#getPositionPlainDateTimeMs())),
      status: this.#session.isOriginalMissing ? "missing" : this.#mediaStatus,
    };
  }

  /** Takes over what changed: a new snapshot if anything in it differs, the sounds, and word to whoever listens. */
  #refresh(): void {
    const nextSnapshot = this.#buildSnapshot();
    const hasChanged = (Object.keys(nextSnapshot) as (keyof RecordingPlayerSnapshot)[]).some(
      (key) => nextSnapshot[key] !== this.#snapshot[key],
    );
    const hasMoved = nextSnapshot.positionMediaMs !== this.#snapshot.positionMediaMs;
    if (hasChanged) this.#snapshot = nextSnapshot;
    this.#syncHeardSound();
    if (hasMoved) this.#reportPosition();
    if (hasChanged) for (const listener of this.#listeners) listener();
  }

  #reportPosition(): void {
    const positionPlainDateTimeMs = this.#getPositionPlainDateTimeMs();
    if (positionPlainDateTimeMs !== null) this.#options.reportPlainDateTimeMs(positionPlainDateTimeMs);
  }

  /** Brings the other recording's sound in step with the point, or stops it where it does not belong. */
  #syncHeardSound(): void {
    const heardRecording = this.#findHeardRecording();
    const positionPlainDateTimeMs = this.#getPositionPlainDateTimeMs();
    if (!this.#isPlaying || !heardRecording || positionPlainDateTimeMs === null)
      stopSounds(this.#heardSounds, this.#options.releaseVolume);
    else
      syncSounds(
        this.#heardSounds,
        [heardRecording],
        positionPlainDateTimeMs,
        this.#createHeardSound,
        this.#options.releaseVolume,
      );
    // The own sound is silent exactly while the other one is heard.
    if (this.#mediaElement)
      this.#mediaElement.muted = this.#heardSourceId !== this.#options.sourceId && this.#snapshot.isHeardSourceCovering;
  }

  #createHeardSound = (recording: PlayableRecording): HeardSound => {
    const heardSound = this.#options.createHeardSound(recording);
    heardSound.playbackRate = this.#playbackRate;
    // A sound that cannot play (its original is missing) gives way to the own sound.
    heardSound.addEventListener("error", () => {
      this.#failedHeardSourceId = recording.sourceId;
      this.#refresh();
    });
    return heardSound;
  };

  #stopPlaying(): void {
    cancelAnimationFrame(this.#frame);
    this.#isPlaying = false;
    if (this.#mediaElement && !this.#mediaElement.paused) this.#mediaElement.pause();
  }

  /** Reads the point from the medium once per frame while it plays; at the end of the file the playback stops. */
  #followMedium = (): void => {
    const mediaElement = this.#mediaElement;
    if (!this.#isPlaying || !mediaElement) return;
    const mediaMs = mediaElement.currentTime * SECOND_DURATION_MS;
    const durationMs = this.#getDurationMs();
    if (mediaElement.ended || (durationMs > 0 && mediaMs >= durationMs)) {
      this.#positionMediaMs = durationMs;
      this.#stopPlaying();
    } else {
      this.#positionMediaMs = this.#clampToRecording(mediaMs);
      this.#frame = requestAnimationFrame(this.#followMedium);
    }
    this.#refresh();
  };

  #listenToMedium(mediaElement: HTMLMediaElement): void {
    this.#mediaListening = new AbortController();
    const { signal } = this.#mediaListening;
    mediaElement.addEventListener("loadedmetadata", () => this.#takeUpMedium(mediaElement), { signal });
    mediaElement.addEventListener("error", this.#giveUpMedium, { signal });
    // Paused from outside (a media key, the system): the player follows. Its own pause has cleared `#isPlaying`.
    mediaElement.addEventListener("pause", this.pause, { signal });
    mediaElement.addEventListener("ended", this.#standAtEnd, { signal });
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
    if (this.#getDurationMs() > 0) this.#positionMediaMs = this.#getDurationMs();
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

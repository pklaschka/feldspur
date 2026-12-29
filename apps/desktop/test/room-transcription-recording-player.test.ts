// @vitest-environment happy-dom
/**
 * The player of the recording open in the room “Transkription”
 * (`apps/desktop/src/renderer/rooms/transcription/recording/recordingMediaPlayer.ts`), with stand-ins for the media
 * element and for the second player that lends another recording's sound.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { AudioSourceSound } from "../src/renderer/rooms/transcription/recording/audioSourcePlayer.ts";
import { RecordingMediaPlayer } from "../src/renderer/rooms/transcription/recording/recordingMediaPlayer.ts";
import type {
  RecordingMediaPlayerOptions,
  RecordingPlayerSession,
} from "../src/renderer/rooms/transcription/recording/recordingMediaPlayerOptions.ts";
import type { PlayableRecording } from "../src/renderer/session/index.ts";

/** The open recording: ten minutes, starting at second 1000 of the time axis. */
const DURATION_MS = 600_000;
const START_PLAIN_DATE_TIME_MS = 1_000_000;
/** Another recording that runs from minute 2 to minute 5 of the open one. */
const OTHER_RECORDING: PlayableRecording = {
  sourceId: "other",
  startPlainDateTimeMs: START_PLAIN_DATE_TIME_MS + 120_000,
  endPlainDateTimeMs: START_PLAIN_DATE_TIME_MS + 300_000,
  appliedVolume: null,
};
const SESSION: RecordingPlayerSession = {
  recordingDurationMs: DURATION_MS,
  startPlainDateTimeMs: START_PLAIN_DATE_TIME_MS,
  isOriginalMissing: false,
  appliedVolume: null,
  audioSourceCandidates: [OTHER_RECORDING],
};

/** `readyState` of a medium that is loading, that has read its header, and that can play on. */
const READY_STATE = { nothing: 0, metadata: 1, enoughData: 4 } as const;

/** The `readyState` other recordings' sounds are made with. */
let audioSourceReadyState: number = READY_STATE.enoughData;

/** The frames the player asked for and that have not run yet. */
let pendingFrames: FrameRequestCallback[] = [];

/** A media element as far as the player uses it: it plays and pauses on request and reports what a real one would. */
class StandInMedium extends EventTarget {
  currentTime = 0;
  duration = DURATION_MS / 1000;
  playbackRate = 1;
  muted = false;
  paused = true;
  ended = false;
  error: object | null = null;
  readyState: number = READY_STATE.nothing;
  seeking = false;
  play = vi.fn(async () => {
    this.paused = false;
  });
  pause = vi.fn(() => {
    if (this.paused) return;
    this.paused = true;
    // Reported a moment late, as a real one does.
    queueMicrotask(() => this.dispatchEvent(new Event("pause")));
  });
  removeAttribute = vi.fn();
  load = vi.fn();
  /** The medium has loaded: it can be sought and played. */
  becomeReady(): void {
    this.readyState = READY_STATE.enoughData;
    this.dispatchEvent(new Event("loadedmetadata"));
  }
  /** The medium plays on by itself for a while, at its tempo. */
  advance(durationMs: number): void {
    this.currentTime += (durationMs / 1000) * this.playbackRate;
  }
}

describe("player of the open recording", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    pendingFrames = [];
    audioSourceReadyState = READY_STATE.enoughData;
    vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => pendingFrames.push(frame));
    vi.stubGlobal("cancelAnimationFrame", () => {
      pendingFrames = [];
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  describe("medium", () => {
    it("is loading until the medium reports, then ready at the point it was made with", () => {
      // Given a player that was sent to 8:22 before any medium was there
      const { player, medium } = createPlayer({ positionMediaMs: 502_000 });
      expect(player.getSnapshot().status).toBe("loading");
      // When the medium is attached and has read its header
      player.attach(asMediaElement(medium));
      expect(player.getSnapshot().status).toBe("loading");
      medium.becomeReady();
      // Then the player is ready and the medium stands at that point, paused
      expect(player.getSnapshot()).toMatchObject({ status: "ready", positionMediaMs: 502_000, isPlaying: false });
      expect(medium.currentTime).toBe(502);
      expect(medium.play).not.toHaveBeenCalled();
    });

    it("keeps a point asked for while the medium loads and applies it once it is ready", () => {
      const { player, medium } = createPlayer();
      player.attach(asMediaElement(medium));
      // When the arrival seeks before the medium is ready
      player.pause();
      player.seek(61_500);
      expect(medium.currentTime).toBe(0);
      medium.becomeReady();
      // Then the medium goes there
      expect(medium.currentTime).toBe(61.5);
      expect(player.getSnapshot().positionMediaMs).toBe(61_500);
    });

    it("takes up a medium that is ready already when it is attached", () => {
      const { player, medium } = createPlayer({ positionMediaMs: 10_000 });
      medium.readyState = READY_STATE.metadata;
      player.attach(asMediaElement(medium));
      expect(player.getSnapshot().status).toBe("ready");
      expect(medium.currentTime).toBe(10);
    });

    it("says that a medium cannot be played, and does not play it", () => {
      const { player, medium } = createPlayer();
      player.attach(asMediaElement(medium));
      medium.dispatchEvent(new Event("error"));
      expect(player.getSnapshot().status).toBe("unplayable");
      player.togglePlayback();
      expect(medium.play).not.toHaveBeenCalled();
    });

    it("loads a medium that could not be played once more when asked to", () => {
      // Given a medium that gave up
      const { player, medium } = createPlayer();
      player.attach(asMediaElement(medium));
      medium.dispatchEvent(new Event("error"));
      // When
      player.reload();
      // Then it loads, and is ready once the medium is
      expect(medium.load).toHaveBeenCalledTimes(1);
      expect(player.getSnapshot().status).toBe("loading");
      medium.becomeReady();
      expect(player.getSnapshot().status).toBe("ready");
    });

    it("says that the original is missing, whatever the medium reports", () => {
      const { player, medium } = createPlayer({ session: { ...SESSION, isOriginalMissing: true } });
      player.attach(asMediaElement(medium));
      medium.becomeReady();
      expect(player.getSnapshot().status).toBe("missing");
      player.play();
      expect(medium.play).not.toHaveBeenCalled();
    });

    it("takes the length from the medium where the session does not know it", () => {
      const { player, medium } = createPlayer({ session: { ...SESSION, recordingDurationMs: null } });
      expect(player.getSnapshot().recordingDurationMs).toBe(0);
      player.attach(asMediaElement(medium));
      medium.becomeReady();
      expect(player.getSnapshot().recordingDurationMs).toBe(DURATION_MS);
    });

    it("stops and is loading again once the medium is taken away, and can be attached again", () => {
      const { player, medium } = createReadyPlayer();
      player.play();
      player.attach(null);
      expect(medium.pause).toHaveBeenCalled();
      expect(player.getSnapshot()).toMatchObject({ status: "loading", isPlaying: false });
      // And a later report of the old medium changes nothing
      medium.dispatchEvent(new Event("error"));
      expect(player.getSnapshot().status).toBe("loading");
      player.attach(asMediaElement(medium));
      expect(player.getSnapshot().status).toBe("ready");
    });
  });

  describe("playing", () => {
    it("plays, follows the medium frame by frame and pauses", () => {
      const { player, medium } = createReadyPlayer({ positionMediaMs: 60_000 });
      const reports = vi.fn();
      player.subscribe(reports);
      // When it plays and the medium moves on by 40 ms
      player.play();
      expect(player.getSnapshot().isPlaying).toBe(true);
      expect(medium.play).toHaveBeenCalledTimes(1);
      medium.advance(40);
      runFrame();
      // Then the point follows
      expect(player.getSnapshot().positionMediaMs).toBe(60_040);
      // And pausing stops the medium and the reports
      player.pause();
      expect(medium.paused).toBe(true);
      expect(player.getSnapshot().isPlaying).toBe(false);
      const reportCount = reports.mock.calls.length;
      medium.advance(40);
      runFrame();
      expect(reports).toHaveBeenCalledTimes(reportCount);
    });

    it("plays on when it is paused and started again before the medium has reported the pause", async () => {
      // Given a medium as in the browser: it reports a pause late, and gives up a start that was paused with an error
      const { player, medium } = createReadyPlayer({ positionMediaMs: 60_000 });
      let giveUpFirstStart: (reason: DOMException) => void = () => {};
      medium.play.mockImplementationOnce(() => {
        medium.paused = false;
        return new Promise((_resolve, reject) => (giveUpFirstStart = reject));
      });
      medium.pause.mockImplementationOnce(() => {
        medium.paused = true;
      });
      player.togglePlayback();
      // When it is paused and started again, and only then the medium reports both
      player.togglePlayback();
      player.togglePlayback();
      medium.dispatchEvent(new Event("pause"));
      giveUpFirstStart(new DOMException("interrupted by a call to pause()", "AbortError"));
      await Promise.resolve();
      // Then it plays
      expect(player.getSnapshot().isPlaying).toBe(true);
      expect(medium.paused).toBe(false);
      // And a pause from outside still counts
      medium.pause();
      await Promise.resolve();
      expect(player.getSnapshot().isPlaying).toBe(false);
    });

    it("stays paused when the medium refuses to play", async () => {
      const { player, medium } = createReadyPlayer();
      medium.play.mockRejectedValueOnce(new DOMException("no supported source", "NotSupportedError"));
      player.play();
      await Promise.resolve();
      await Promise.resolve();
      expect(player.getSnapshot().isPlaying).toBe(false);
    });

    it("goes one second back when it resumes with “Abspielen, Anhalten”", () => {
      const { player, medium } = createReadyPlayer({ positionMediaMs: 60_000 });
      player.togglePlayback();
      expect(medium.currentTime).toBe(59);
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 59_000, isPlaying: true });
      // And the second press pauses where it stands
      player.togglePlayback();
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 59_000, isPlaying: false });
    });

    it("counts what was heard from the point it was last sent to, across a pause", () => {
      // Given a player sent to 1:00 that played for five seconds
      const { player, medium } = createReadyPlayer();
      player.seek(60_000);
      player.play();
      medium.advance(5000);
      runFrame();
      // When it is paused and resumed (one second back)
      player.togglePlayback();
      player.togglePlayback();
      // Then the stretch heard still begins at 1:00, and a skip begins a new one
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 64_000, listeningStartMediaMs: 60_000 });
      player.skip(5000);
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 69_000, listeningStartMediaMs: 69_000 });
    });

    it("keeps the point it was paused at as the active one while the step back is played again", () => {
      // Given a player that stands at 1:00
      const { player, medium } = createReadyPlayer();
      player.seek(60_000);
      expect(player.getSnapshot().activeMediaMs).toBe(60_000);
      // When it is started, one second back
      player.togglePlayback();
      // Then the active point stays, and moves on once the playback has passed it
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 59_000, activeMediaMs: 60_000 });
      medium.advance(1500);
      runFrame();
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 60_500, activeMediaMs: 60_500 });
      // And a jump while the step back is played again counts at once
      player.togglePlayback();
      player.togglePlayback();
      player.seek(30_000);
      expect(player.getSnapshot().activeMediaMs).toBe(30_000);
    });

    it("does not go back before the start of the file when it resumes there", () => {
      const { player } = createReadyPlayer({ positionMediaMs: 400 });
      player.togglePlayback();
      expect(player.getSnapshot().positionMediaMs).toBe(0);
    });

    it("stops at the end of the file, and “Abspielen” starts again a second before it", () => {
      const { player, medium } = createReadyPlayer({ positionMediaMs: DURATION_MS - 100 });
      player.play();
      // When the medium runs into its end
      medium.advance(100);
      medium.ended = true;
      runFrame();
      // Then the playback stands at the end, paused
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: DURATION_MS, isPlaying: false });
      // And the next “Abspielen” starts a second before the end
      medium.ended = false;
      player.togglePlayback();
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: DURATION_MS - 1000, isPlaying: true });
      expect(medium.currentTime).toBe((DURATION_MS - 1000) / 1000);
    });

    it("follows a pause that comes from outside (a media key)", async () => {
      const { player, medium } = createReadyPlayer();
      player.play();
      medium.pause();
      await Promise.resolve();
      expect(player.getSnapshot().isPlaying).toBe(false);
    });

    it("plays on when it is told of the last pause only after it was started again", async () => {
      // Given: a start cut short by a pause, which the medium reports late, both as an event and at the start itself
      const { player, medium } = createReadyPlayer();
      medium.play.mockImplementationOnce(() => {
        medium.paused = false;
        return Promise.reject(
          new DOMException("The play() request was interrupted by a call to pause().", "AbortError"),
        );
      });
      player.play();
      player.pause();
      // When
      player.play();
      medium.dispatchEvent(new Event("pause"));
      await Promise.resolve();
      // Then
      expect(player.getSnapshot().isPlaying).toBe(true);
      expect(medium.paused).toBe(false);
    });

    it("stays paused when the medium refuses to play", async () => {
      const { player, medium } = createReadyPlayer();
      medium.play.mockRejectedValueOnce(new DOMException("gone"));
      player.play();
      await Promise.resolve();
      await Promise.resolve();
      expect(player.getSnapshot().isPlaying).toBe(false);
    });
  });

  describe("seeking and tempo", () => {
    it.each`
      situation                        | fromMediaMs | deltaDurationMs | positionMediaMs
      ${"five seconds on"}             | ${60_000}   | ${5000}         | ${65_000}
      ${"five seconds back"}           | ${60_000}   | ${-5000}        | ${55_000}
      ${"back near the start: clamps"} | ${2000}     | ${-5000}        | ${0}
      ${"on near the end: clamps"}     | ${598_000}  | ${5000}         | ${600_000}
    `("skips $situation", ({ fromMediaMs, deltaDurationMs, positionMediaMs }) => {
      const { player, medium } = createReadyPlayer({ positionMediaMs: fromMediaMs });
      player.skip(deltaDurationMs);
      expect(player.getSnapshot().positionMediaMs).toBe(positionMediaMs);
      expect(medium.currentTime).toBe(positionMediaMs / 1000);
    });

    it("seeks without starting to play, and keeps playing when it was", () => {
      const { player, medium } = createReadyPlayer();
      player.seek(30_000);
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 30_000, isPlaying: false });
      player.play();
      player.seek(90_000);
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 90_000, isPlaying: true });
      expect(medium.currentTime).toBe(90);
    });

    it("sets the tempo on the medium, also on one that gets ready later", () => {
      const { player, medium } = createPlayer({ playbackRate: 0.75 });
      player.attach(asMediaElement(medium));
      medium.becomeReady();
      expect(medium.playbackRate).toBe(0.75);
      player.setPlaybackRate(1.5);
      expect(medium.playbackRate).toBe(1.5);
      expect(player.getSnapshot().playbackRate).toBe(1.5);
    });

    it("hands out a new snapshot only when something changed", () => {
      const { player } = createReadyPlayer({ positionMediaMs: 30_000 });
      const reports = vi.fn();
      player.subscribe(reports);
      const snapshot = player.getSnapshot();
      player.seek(30_000);
      expect(player.getSnapshot()).toBe(snapshot);
      expect(reports).not.toHaveBeenCalled();
      player.seek(31_000);
      expect(player.getSnapshot()).not.toBe(snapshot);
      expect(reports).toHaveBeenCalledTimes(1);
    });
  });

  describe("time axis", () => {
    it("reports the moment on the time axis at every move", () => {
      const { player, reportPlainDateTimeMs } = createReadyPlayer();
      player.seek(30_000);
      expect(reportPlainDateTimeMs).toHaveBeenLastCalledWith(START_PLAIN_DATE_TIME_MS + 30_000);
    });

    it("reports where it stands when the session's view comes in, and follows a recording that moved", () => {
      const { player, reportPlainDateTimeMs } = createReadyPlayer({ positionMediaMs: 30_000 });
      player.updateSession({ ...SESSION, startPlainDateTimeMs: START_PLAIN_DATE_TIME_MS + 7000 });
      expect(reportPlainDateTimeMs).toHaveBeenLastCalledWith(START_PLAIN_DATE_TIME_MS + 37_000);
    });

    it("reports nothing for a recording without a place on the time axis", () => {
      const { player, reportPlainDateTimeMs } = createReadyPlayer({
        session: { ...SESSION, startPlainDateTimeMs: null },
      });
      player.seek(30_000);
      expect(reportPlainDateTimeMs).not.toHaveBeenCalled();
    });
  });

  describe("sound of another recording", () => {
    it("starts the other recording together with the picture, at the matching point, and mutes the own sound", () => {
      // Given the open recording at minute 3, with the other recording chosen (it starts at minute 2)
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      expect(player.getSnapshot()).toMatchObject({ audioSourceId: "other", isAudioSourceCovering: true });
      // When it plays
      player.play();
      // Then the other sound stands ready at its minute 1, and the picture waits for it
      expect(audioSourceSounds).toHaveLength(1);
      const [audioSourceSound] = audioSourceSounds as [StandInMedium];
      expect(audioSourceSound.currentTime).toBe(60);
      expect(player.getSnapshot()).toMatchObject({ isPlaying: true, isWarmingUp: true, positionMediaMs: 180_000 });
      // And both start with the same frame, the own sound silent
      runFrame();
      expect(medium.play).toHaveBeenCalledTimes(1);
      expect(audioSourceSound.play).toHaveBeenCalledTimes(1);
      expect(medium.muted).toBe(true);
      // And once both are heard, the point moves on
      passTime(40, medium, audioSourceSound);
      expect(player.getSnapshot()).toMatchObject({ isWarmingUp: false, positionMediaMs: 180_040 });
    });

    it("keeps the file of the other sound through a pause, and lets go of it when the recording is left", () => {
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      startTogether(player, medium, audioSourceSounds);
      // When
      player.pause();
      // Then
      expect(audioSourceSounds[0]!.paused).toBe(true);
      expect(audioSourceSounds[0]!.load).not.toHaveBeenCalled();
      // When it plays again, then with the same sound
      startTogether(player, medium, audioSourceSounds);
      expect(audioSourceSounds).toHaveLength(1);
      expect(audioSourceSounds[0]!.paused).toBe(false);
      player.dispose();
      expect(audioSourceSounds[0]!.load).toHaveBeenCalled();
    });

    it("waits for a sound that is still loading, but at most half a second", () => {
      audioSourceReadyState = READY_STATE.metadata;
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      player.play();
      passTime(400, medium);
      expect(medium.play).not.toHaveBeenCalled();
      // When half a second has passed, then the picture goes ahead
      passTime(100, medium);
      expect(medium.play).toHaveBeenCalledTimes(1);
      expect(audioSourceSounds[0]!.play).not.toHaveBeenCalled();
      expect(player.getSnapshot()).toMatchObject({ isPlaying: true, isWarmingUp: false });
    });

    it("leaves the medium standing when it is paused during the warm-up, also when the pause is reported late", () => {
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      player.play();
      medium.dispatchEvent(new Event("pause"));
      expect(player.getSnapshot().isPlaying).toBe(true);
      player.pause();
      passTime(1000, medium);
      expect(player.getSnapshot()).toMatchObject({ isPlaying: false, isWarmingUp: false });
      expect(medium.play).not.toHaveBeenCalled();
      expect(audioSourceSounds[0]!.play).not.toHaveBeenCalled();
    });

    it("brings a sound that is a little behind back in step by its tempo, on top of the tempo chosen", () => {
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
        playbackRate: 1.5,
      });
      startTogether(player, medium, audioSourceSounds);
      const audioSourceSound = audioSourceSounds[0]!;
      // When the sound falls 30 ms behind
      audioSourceSound.currentTime -= 0.045;
      passTime(20, medium, audioSourceSound);
      // Then it runs faster, and the picture does not
      expect(audioSourceSound.playbackRate).toBeGreaterThan(1.5);
      expect(audioSourceSound.playbackRate).toBeLessThanOrEqual(1.5 * 1.05);
      expect(medium.playbackRate).toBe(1.5);
      // And after a while it is in step, at the tempo chosen
      for (let frameCount = 0; frameCount < 200; frameCount++) passTime(20, medium, audioSourceSound);
      expect(audioSourceSound.playbackRate).toBe(1.5);
      expect(Math.abs(audioSourceSound.currentTime + 120 - medium.currentTime)).toBeLessThan(0.01);
    });

    it("plays the own sound where the other recording does not run, and says so", () => {
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 60_000,
        audioSourceId: "other",
      });
      expect(player.getSnapshot().isAudioSourceCovering).toBe(false);
      player.play();
      expect(audioSourceSounds).toHaveLength(0);
      expect(medium.muted).toBe(false);
      // When the playback reaches the other recording
      medium.currentTime = 121;
      runFrame();
      // Then its sound takes over
      expect(player.getSnapshot().isAudioSourceCovering).toBe(true);
      expect(audioSourceSounds).toHaveLength(1);
      expect(medium.muted).toBe(true);
    });

    it("starts both together again after a seek while playing, at the tempo chosen last", () => {
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
        playbackRate: 0.75,
      });
      startTogether(player, medium, audioSourceSounds);
      const audioSourceSound = audioSourceSounds[0]!;
      expect(audioSourceSound.playbackRate).toBe(0.75);
      // When
      player.seek(240_000);
      player.setPlaybackRate(1.25);
      // Then both stand at the new point and start from there
      expect([medium.currentTime, audioSourceSound.currentTime]).toEqual([240, 120]);
      expect([medium.paused, audioSourceSound.paused]).toEqual([true, true]);
      runFrame();
      expect([medium.paused, audioSourceSound.paused]).toEqual([false, false]);
      expect([medium.playbackRate, audioSourceSound.playbackRate]).toEqual([1.25, 1.25]);
    });

    it("plays on at once when a seek during the warm-up leads to where the other recording does not run", () => {
      const { player, medium } = createReadyPlayer({ positionMediaMs: 180_000, audioSourceId: "other" });
      player.play();
      player.seek(60_000);
      expect(medium.paused).toBe(false);
      expect(player.getSnapshot()).toMatchObject({ isPlaying: true, isWarmingUp: false });
    });

    it("goes back to the own sound when it is chosen again", () => {
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      player.play();
      player.setAudioSource("open");
      expect(audioSourceSounds[0]!.pause).toHaveBeenCalled();
      expect(medium.paused).toBe(false);
      expect(medium.muted).toBe(false);
      expect(player.getSnapshot()).toMatchObject({ audioSourceId: "open", isAudioSourceCovering: true });
    });

    it("takes a recording that cannot be chosen as the own sound", () => {
      const { player } = createReadyPlayer();
      player.setAudioSource("unknown");
      expect(player.getSnapshot().audioSourceId).toBe("open");
    });

    it("falls back to the own sound when the other recording's file cannot play", () => {
      const { player, medium, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      player.play();
      audioSourceSounds[0]!.dispatchEvent(new Event("error"));
      expect(player.getSnapshot().isAudioSourceCovering).toBe(false);
      expect(medium.muted).toBe(false);
    });
  });

  it("stops everything when it is disposed of, and keeps its point", () => {
    const { player, medium, audioSourceSounds } = createReadyPlayer({
      positionMediaMs: 180_000,
      audioSourceId: "other",
    });
    player.play();
    player.dispose();
    expect(medium.paused).toBe(true);
    expect(audioSourceSounds[0]!.pause).toHaveBeenCalled();
    expect(player.getSnapshot()).toMatchObject({ isPlaying: false, positionMediaMs: 180_000 });
  });
});

/** Plays with another recording's sound until the warm-up is over. */
function startTogether(
  player: RecordingMediaPlayer,
  medium: StandInMedium,
  audioSourceSounds: readonly StandInMedium[],
): void {
  player.play();
  runFrame();
  passTime(20, medium, audioSourceSounds[0]!);
}

/** Lets one frame pass: everything asked for so far runs once. */
function runFrame(): void {
  const frames = pendingFrames;
  pendingFrames = [];
  for (const frame of frames) frame(0);
}

/** Lets time pass for media that play, and then a frame. */
function passTime(durationMs: number, ...mediaElements: readonly StandInMedium[]): void {
  vi.advanceTimersByTime(durationMs);
  for (const mediaElement of mediaElements) if (!mediaElement.paused) mediaElement.advance(durationMs);
  runFrame();
}

/** A player whose medium is attached and ready. */
function createReadyPlayer(options: Partial<RecordingMediaPlayerOptions> = {}) {
  const created = createPlayer(options);
  created.player.attach(asMediaElement(created.medium));
  created.medium.becomeReady();
  return created;
}

function asMediaElement(medium: StandInMedium) {
  return medium as unknown as HTMLMediaElement;
}

function createPlayer(options: Partial<RecordingMediaPlayerOptions> = {}) {
  const audioSourceSounds: StandInMedium[] = [];
  const reportPlainDateTimeMs = vi.fn();
  const player = new RecordingMediaPlayer({
    sourceId: "open",
    session: SESSION,
    positionMediaMs: 0,
    playbackRate: 1,
    audioSourceId: "open",
    createAudioSourceSound: () => {
      const audioSourceSound = new StandInMedium();
      audioSourceSound.readyState = audioSourceReadyState;
      audioSourceSounds.push(audioSourceSound);
      return audioSourceSound as unknown as AudioSourceSound;
    },
    applyVolume: vi.fn(),
    releaseVolume: vi.fn(),
    reportPlainDateTimeMs,
    ...options,
  });
  const medium = new StandInMedium();
  return { player, medium, audioSourceSounds, reportPlainDateTimeMs };
}

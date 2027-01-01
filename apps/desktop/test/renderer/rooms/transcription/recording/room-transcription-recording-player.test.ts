// @vitest-environment happy-dom
/**
 * The player of the recording open in the room “Transkription”
 * (`apps/desktop/src/renderer/rooms/transcription/recordingPlayer/recordingMediaPlayer.ts`), with stand-ins for the media
 * element and for the second player that lends another recording's sound.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { AudioSourceSound } from "../../../../../src/renderer/rooms/transcription/recordingPlayer/audioSourcePlayer.ts";
import { RecordingMediaPlayer } from "../../../../../src/renderer/rooms/transcription/recordingPlayer/recordingMediaPlayer.ts";
import type {
  RecordingMediaPlayerOptions,
  RecordingPlayerSession,
} from "../../../../../src/renderer/rooms/transcription/recordingPlayer/recordingMediaPlayerOptions.ts";
import type { PlayableRecording } from "../../../../../src/renderer/model/playback/playableRecordings.ts";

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

/** `readyState` of a media element that is loading, that has read its header, and that can play on. */
const READY_STATE = { nothing: 0, metadata: 1, enoughData: 4 } as const;

/** The `readyState` other recordings' sounds are made with. */
let audioSourceReadyState: number = READY_STATE.enoughData;

/** The frames the player asked for and that have not run yet. */
let pendingFrames: FrameRequestCallback[] = [];

/** A media element as far as the player uses it: it plays and pauses on request and reports what a real one would. */
class StandInMediaElement extends EventTarget {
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
  /** The media element has loaded: it can be sought and played. */
  becomeReady(): void {
    this.readyState = READY_STATE.enoughData;
    this.dispatchEvent(new Event("loadedmetadata"));
  }
  /** The media element plays on by itself for a while, at its tempo. */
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

  describe("media element", () => {
    it("is loading until the media element reports, then ready at the point it was made with", () => {
      // Given a player that was sent to 8:22 before any media element was there
      const { player, standInMediaElement } = createPlayer({ positionMediaMs: 502_000 });
      expect(player.getSnapshot().status).toBe("loading");
      // When the media element is attached and has read its header
      player.attach(asMediaElement(standInMediaElement));
      expect(player.getSnapshot().status).toBe("loading");
      standInMediaElement.becomeReady();
      // Then the player is ready and the media element stands at that point, paused
      expect(player.getSnapshot()).toMatchObject({ status: "ready", positionMediaMs: 502_000, isPlaying: false });
      expect(standInMediaElement.currentTime).toBe(502);
      expect(standInMediaElement.play).not.toHaveBeenCalled();
    });

    it("keeps a point asked for while the media element loads and applies it once it is ready", () => {
      const { player, standInMediaElement } = createPlayer();
      player.attach(asMediaElement(standInMediaElement));
      // When the arrival seeks before the media element is ready
      player.pause();
      player.seek(61_500);
      expect(standInMediaElement.currentTime).toBe(0);
      standInMediaElement.becomeReady();
      // Then the media element goes there
      expect(standInMediaElement.currentTime).toBe(61.5);
      expect(player.getSnapshot().positionMediaMs).toBe(61_500);
    });

    it("takes up a media element that is ready already when it is attached", () => {
      const { player, standInMediaElement } = createPlayer({ positionMediaMs: 10_000 });
      standInMediaElement.readyState = READY_STATE.metadata;
      player.attach(asMediaElement(standInMediaElement));
      expect(player.getSnapshot().status).toBe("ready");
      expect(standInMediaElement.currentTime).toBe(10);
    });

    it("says that a media element cannot be played, and does not play it", () => {
      const { player, standInMediaElement } = createPlayer();
      player.attach(asMediaElement(standInMediaElement));
      standInMediaElement.dispatchEvent(new Event("error"));
      expect(player.getSnapshot().status).toBe("unplayable");
      player.togglePlayback();
      expect(standInMediaElement.play).not.toHaveBeenCalled();
    });

    it("loads a media element that could not be played once more when asked to", () => {
      // Given a media element that gave up
      const { player, standInMediaElement } = createPlayer();
      player.attach(asMediaElement(standInMediaElement));
      standInMediaElement.dispatchEvent(new Event("error"));
      // When
      player.reload();
      // Then it loads, and is ready once the media element is
      expect(standInMediaElement.load).toHaveBeenCalledTimes(1);
      expect(player.getSnapshot().status).toBe("loading");
      standInMediaElement.becomeReady();
      expect(player.getSnapshot().status).toBe("ready");
    });

    it("says that the original is missing, whatever the media element reports", () => {
      const { player, standInMediaElement } = createPlayer({ session: { ...SESSION, isOriginalMissing: true } });
      player.attach(asMediaElement(standInMediaElement));
      standInMediaElement.becomeReady();
      expect(player.getSnapshot().status).toBe("missing");
      player.play();
      expect(standInMediaElement.play).not.toHaveBeenCalled();
    });

    it("takes the length from the media element where the session does not know it", () => {
      const { player, standInMediaElement } = createPlayer({ session: { ...SESSION, recordingDurationMs: null } });
      expect(player.getSnapshot().recordingDurationMs).toBe(0);
      player.attach(asMediaElement(standInMediaElement));
      standInMediaElement.becomeReady();
      expect(player.getSnapshot().recordingDurationMs).toBe(DURATION_MS);
    });

    it("stops and is loading again once the media element is taken away, and can be attached again", () => {
      const { player, standInMediaElement } = createReadyPlayer();
      player.play();
      player.attach(null);
      expect(standInMediaElement.pause).toHaveBeenCalled();
      expect(player.getSnapshot()).toMatchObject({ status: "loading", isPlaying: false });
      // And a later report of the old media element changes nothing
      standInMediaElement.dispatchEvent(new Event("error"));
      expect(player.getSnapshot().status).toBe("loading");
      player.attach(asMediaElement(standInMediaElement));
      expect(player.getSnapshot().status).toBe("ready");
    });
  });

  describe("playing", () => {
    it("plays, follows the media element frame by frame and pauses", () => {
      const { player, standInMediaElement } = createReadyPlayer({ positionMediaMs: 60_000 });
      const reports = vi.fn();
      player.subscribe(reports);
      // When it plays and the media element moves on by 40 ms
      player.play();
      expect(player.getSnapshot().isPlaying).toBe(true);
      expect(standInMediaElement.play).toHaveBeenCalledTimes(1);
      standInMediaElement.advance(40);
      runFrame();
      // Then the point follows
      expect(player.getSnapshot().positionMediaMs).toBe(60_040);
      // And pausing stops the media element and the reports
      player.pause();
      expect(standInMediaElement.paused).toBe(true);
      expect(player.getSnapshot().isPlaying).toBe(false);
      const reportCount = reports.mock.calls.length;
      standInMediaElement.advance(40);
      runFrame();
      expect(reports).toHaveBeenCalledTimes(reportCount);
    });

    it("plays on when it is paused and started again before the media element has reported the pause", async () => {
      // Given a media element as in the browser: it reports a pause late, and gives up a start that was paused with an
      // error
      const { player, standInMediaElement } = createReadyPlayer({ positionMediaMs: 60_000 });
      let giveUpFirstStart: (reason: DOMException) => void = () => {};
      standInMediaElement.play.mockImplementationOnce(() => {
        standInMediaElement.paused = false;
        return new Promise((_resolve, reject) => (giveUpFirstStart = reject));
      });
      standInMediaElement.pause.mockImplementationOnce(() => {
        standInMediaElement.paused = true;
      });
      player.togglePlayback();
      // When it is paused and started again, and only then the media element reports both
      player.togglePlayback();
      player.togglePlayback();
      standInMediaElement.dispatchEvent(new Event("pause"));
      giveUpFirstStart(new DOMException("interrupted by a call to pause()", "AbortError"));
      await Promise.resolve();
      // Then it plays
      expect(player.getSnapshot().isPlaying).toBe(true);
      expect(standInMediaElement.paused).toBe(false);
      // And a pause from outside still counts
      standInMediaElement.pause();
      await Promise.resolve();
      expect(player.getSnapshot().isPlaying).toBe(false);
    });

    it("stays paused when the media element refuses to play", async () => {
      const { player, standInMediaElement } = createReadyPlayer();
      standInMediaElement.play.mockRejectedValueOnce(new DOMException("no supported source", "NotSupportedError"));
      player.play();
      await Promise.resolve();
      await Promise.resolve();
      expect(player.getSnapshot().isPlaying).toBe(false);
    });

    it("goes one second back when it resumes with “Abspielen, Anhalten”", () => {
      const { player, standInMediaElement } = createReadyPlayer({ positionMediaMs: 60_000 });
      player.togglePlayback();
      expect(standInMediaElement.currentTime).toBe(59);
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 59_000, isPlaying: true });
      // And the second press pauses where it stands
      player.togglePlayback();
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 59_000, isPlaying: false });
    });

    it("counts what was heard from the point it was last sent to, across a pause", () => {
      // Given a player sent to 1:00 that played for five seconds
      const { player, standInMediaElement } = createReadyPlayer();
      player.seek(60_000);
      player.play();
      standInMediaElement.advance(5000);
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
      const { player, standInMediaElement } = createReadyPlayer();
      player.seek(60_000);
      expect(player.getSnapshot().activeMediaMs).toBe(60_000);
      // When it is started, one second back
      player.togglePlayback();
      // Then the active point stays, and moves on once the playback has passed it
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 59_000, activeMediaMs: 60_000 });
      standInMediaElement.advance(1500);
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
      const { player, standInMediaElement } = createReadyPlayer({ positionMediaMs: DURATION_MS - 100 });
      player.play();
      // When the media element runs into its end
      standInMediaElement.advance(100);
      standInMediaElement.ended = true;
      runFrame();
      // Then the playback stands at the end, paused
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: DURATION_MS, isPlaying: false });
      // And the next “Abspielen” starts a second before the end
      standInMediaElement.ended = false;
      player.togglePlayback();
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: DURATION_MS - 1000, isPlaying: true });
      expect(standInMediaElement.currentTime).toBe((DURATION_MS - 1000) / 1000);
    });

    it("follows a pause that comes from outside (a media key)", async () => {
      const { player, standInMediaElement } = createReadyPlayer();
      player.play();
      standInMediaElement.pause();
      await Promise.resolve();
      expect(player.getSnapshot().isPlaying).toBe(false);
    });

    it("plays on when it is told of the last pause only after it was started again", async () => {
      // Given: a start cut short by a pause, which the media element reports late, both as an event and at the start
      // itself
      const { player, standInMediaElement } = createReadyPlayer();
      standInMediaElement.play.mockImplementationOnce(() => {
        standInMediaElement.paused = false;
        return Promise.reject(
          new DOMException("The play() request was interrupted by a call to pause().", "AbortError"),
        );
      });
      player.play();
      player.pause();
      // When
      player.play();
      standInMediaElement.dispatchEvent(new Event("pause"));
      await Promise.resolve();
      // Then
      expect(player.getSnapshot().isPlaying).toBe(true);
      expect(standInMediaElement.paused).toBe(false);
    });

    it("stays paused when the media element refuses to play", async () => {
      const { player, standInMediaElement } = createReadyPlayer();
      standInMediaElement.play.mockRejectedValueOnce(new DOMException("gone"));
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
      const { player, standInMediaElement } = createReadyPlayer({ positionMediaMs: fromMediaMs });
      player.skip(deltaDurationMs);
      expect(player.getSnapshot().positionMediaMs).toBe(positionMediaMs);
      expect(standInMediaElement.currentTime).toBe(positionMediaMs / 1000);
    });

    it("seeks without starting to play, and keeps playing when it was", () => {
      const { player, standInMediaElement } = createReadyPlayer();
      player.seek(30_000);
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 30_000, isPlaying: false });
      player.play();
      player.seek(90_000);
      expect(player.getSnapshot()).toMatchObject({ positionMediaMs: 90_000, isPlaying: true });
      expect(standInMediaElement.currentTime).toBe(90);
    });

    it("sets the tempo on the media element, also on one that gets ready later", () => {
      const { player, standInMediaElement } = createPlayer({ playbackRate: 0.75 });
      player.attach(asMediaElement(standInMediaElement));
      standInMediaElement.becomeReady();
      expect(standInMediaElement.playbackRate).toBe(0.75);
      player.setPlaybackRate(1.5);
      expect(standInMediaElement.playbackRate).toBe(1.5);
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
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      expect(player.getSnapshot()).toMatchObject({ audioSourceId: "other", isAudioSourceCovering: true });
      // When it plays
      player.play();
      // Then the other sound stands ready at its minute 1, and the picture waits for it
      expect(audioSourceSounds).toHaveLength(1);
      const [audioSourceSound] = audioSourceSounds as [StandInMediaElement];
      expect(audioSourceSound.currentTime).toBe(60);
      expect(player.getSnapshot()).toMatchObject({ isPlaying: true, isWarmingUp: true, positionMediaMs: 180_000 });
      // And both start with the same frame, the own sound silent
      runFrame();
      expect(standInMediaElement.play).toHaveBeenCalledTimes(1);
      expect(audioSourceSound.play).toHaveBeenCalledTimes(1);
      expect(standInMediaElement.muted).toBe(true);
      // And once both are heard, the point moves on
      passTime(40, standInMediaElement, audioSourceSound);
      expect(player.getSnapshot()).toMatchObject({ isWarmingUp: false, positionMediaMs: 180_040 });
    });

    it("keeps the file of the other sound through a pause, and lets go of it when the recording is left", () => {
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      startTogether(player, standInMediaElement, audioSourceSounds);
      // When
      player.pause();
      // Then
      expect(audioSourceSounds[0]!.paused).toBe(true);
      expect(audioSourceSounds[0]!.load).not.toHaveBeenCalled();
      // When it plays again, then with the same sound
      startTogether(player, standInMediaElement, audioSourceSounds);
      expect(audioSourceSounds).toHaveLength(1);
      expect(audioSourceSounds[0]!.paused).toBe(false);
      player.dispose();
      expect(audioSourceSounds[0]!.load).toHaveBeenCalled();
    });

    it("waits for a sound that is still loading, but at most half a second", () => {
      audioSourceReadyState = READY_STATE.metadata;
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      player.play();
      passTime(400, standInMediaElement);
      expect(standInMediaElement.play).not.toHaveBeenCalled();
      // When half a second has passed, then the picture goes ahead
      passTime(100, standInMediaElement);
      expect(standInMediaElement.play).toHaveBeenCalledTimes(1);
      expect(audioSourceSounds[0]!.play).not.toHaveBeenCalled();
      expect(player.getSnapshot()).toMatchObject({ isPlaying: true, isWarmingUp: false });
    });

    it("leaves the media element standing when it is paused during the warm-up, also when the pause is reported late", () => {
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      player.play();
      standInMediaElement.dispatchEvent(new Event("pause"));
      expect(player.getSnapshot().isPlaying).toBe(true);
      player.pause();
      passTime(1000, standInMediaElement);
      expect(player.getSnapshot()).toMatchObject({ isPlaying: false, isWarmingUp: false });
      expect(standInMediaElement.play).not.toHaveBeenCalled();
      expect(audioSourceSounds[0]!.play).not.toHaveBeenCalled();
    });

    it("brings a sound that is a little behind back in step by its tempo, on top of the tempo chosen", () => {
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
        playbackRate: 1.5,
      });
      startTogether(player, standInMediaElement, audioSourceSounds);
      const audioSourceSound = audioSourceSounds[0]!;
      // When the sound falls 30 ms behind
      audioSourceSound.currentTime -= 0.045;
      passTime(20, standInMediaElement, audioSourceSound);
      // Then it runs faster, and the picture does not
      expect(audioSourceSound.playbackRate).toBeGreaterThan(1.5);
      expect(audioSourceSound.playbackRate).toBeLessThanOrEqual(1.5 * 1.05);
      expect(standInMediaElement.playbackRate).toBe(1.5);
      // And after a while it is in step, at the tempo chosen
      for (let frameCount = 0; frameCount < 200; frameCount++) passTime(20, standInMediaElement, audioSourceSound);
      expect(audioSourceSound.playbackRate).toBe(1.5);
      expect(Math.abs(audioSourceSound.currentTime + 120 - standInMediaElement.currentTime)).toBeLessThan(0.01);
    });

    it("plays the own sound where the other recording does not run, and says so", () => {
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 60_000,
        audioSourceId: "other",
      });
      expect(player.getSnapshot().isAudioSourceCovering).toBe(false);
      player.play();
      expect(audioSourceSounds).toHaveLength(0);
      expect(standInMediaElement.muted).toBe(false);
      // When the playback reaches the other recording
      standInMediaElement.currentTime = 121;
      runFrame();
      // Then its sound takes over
      expect(player.getSnapshot().isAudioSourceCovering).toBe(true);
      expect(audioSourceSounds).toHaveLength(1);
      expect(standInMediaElement.muted).toBe(true);
    });

    it("starts both together again after a seek while playing, at the tempo chosen last", () => {
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
        playbackRate: 0.75,
      });
      startTogether(player, standInMediaElement, audioSourceSounds);
      const audioSourceSound = audioSourceSounds[0]!;
      expect(audioSourceSound.playbackRate).toBe(0.75);
      // When
      player.seek(240_000);
      player.setPlaybackRate(1.25);
      // Then both stand at the new point and start from there
      expect([standInMediaElement.currentTime, audioSourceSound.currentTime]).toEqual([240, 120]);
      expect([standInMediaElement.paused, audioSourceSound.paused]).toEqual([true, true]);
      runFrame();
      expect([standInMediaElement.paused, audioSourceSound.paused]).toEqual([false, false]);
      expect([standInMediaElement.playbackRate, audioSourceSound.playbackRate]).toEqual([1.25, 1.25]);
    });

    it("plays on at once when a seek during the warm-up leads to where the other recording does not run", () => {
      const { player, standInMediaElement } = createReadyPlayer({ positionMediaMs: 180_000, audioSourceId: "other" });
      player.play();
      player.seek(60_000);
      expect(standInMediaElement.paused).toBe(false);
      expect(player.getSnapshot()).toMatchObject({ isPlaying: true, isWarmingUp: false });
    });

    it("goes back to the own sound when it is chosen again", () => {
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      player.play();
      player.setAudioSource("open");
      expect(audioSourceSounds[0]!.pause).toHaveBeenCalled();
      expect(standInMediaElement.paused).toBe(false);
      expect(standInMediaElement.muted).toBe(false);
      expect(player.getSnapshot()).toMatchObject({ audioSourceId: "open", isAudioSourceCovering: true });
    });

    it("takes a recording that cannot be chosen as the own sound", () => {
      const { player } = createReadyPlayer();
      player.setAudioSource("unknown");
      expect(player.getSnapshot().audioSourceId).toBe("open");
    });

    it("falls back to the own sound when the other recording's file cannot play", () => {
      const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
        positionMediaMs: 180_000,
        audioSourceId: "other",
      });
      player.play();
      audioSourceSounds[0]!.dispatchEvent(new Event("error"));
      expect(player.getSnapshot().isAudioSourceCovering).toBe(false);
      expect(standInMediaElement.muted).toBe(false);
    });
  });

  it("stops everything when it is disposed of, and keeps its point", () => {
    const { player, standInMediaElement, audioSourceSounds } = createReadyPlayer({
      positionMediaMs: 180_000,
      audioSourceId: "other",
    });
    player.play();
    player.dispose();
    expect(standInMediaElement.paused).toBe(true);
    expect(audioSourceSounds[0]!.pause).toHaveBeenCalled();
    expect(player.getSnapshot()).toMatchObject({ isPlaying: false, positionMediaMs: 180_000 });
  });
});

/** Plays with another recording's sound until the warm-up is over. */
function startTogether(
  player: RecordingMediaPlayer,
  standInMediaElement: StandInMediaElement,
  audioSourceSounds: readonly StandInMediaElement[],
): void {
  player.play();
  runFrame();
  passTime(20, standInMediaElement, audioSourceSounds[0]!);
}

/** Lets one frame pass: everything asked for so far runs once. */
function runFrame(): void {
  const frames = pendingFrames;
  pendingFrames = [];
  for (const frame of frames) frame(0);
}

/** Lets time pass for media that play, and then a frame. */
function passTime(durationMs: number, ...mediaElements: readonly StandInMediaElement[]): void {
  vi.advanceTimersByTime(durationMs);
  for (const mediaElement of mediaElements) if (!mediaElement.paused) mediaElement.advance(durationMs);
  runFrame();
}

/** A player whose media element is attached and ready. */
function createReadyPlayer(options: Partial<RecordingMediaPlayerOptions> = {}) {
  const created = createPlayer(options);
  created.player.attach(asMediaElement(created.standInMediaElement));
  created.standInMediaElement.becomeReady();
  return created;
}

function asMediaElement(standInMediaElement: StandInMediaElement) {
  return standInMediaElement as unknown as HTMLMediaElement;
}

function createPlayer(options: Partial<RecordingMediaPlayerOptions> = {}) {
  const audioSourceSounds: StandInMediaElement[] = [];
  const reportPlainDateTimeMs = vi.fn();
  const player = new RecordingMediaPlayer({
    sourceId: "open",
    session: SESSION,
    positionMediaMs: 0,
    playbackRate: 1,
    audioSourceId: "open",
    createAudioSourceSound: () => {
      const audioSourceSound = new StandInMediaElement();
      audioSourceSound.readyState = audioSourceReadyState;
      audioSourceSounds.push(audioSourceSound);
      return audioSourceSound as unknown as AudioSourceSound;
    },
    applyVolume: vi.fn(),
    releaseVolume: vi.fn(),
    reportPlainDateTimeMs,
    ...options,
  });
  const standInMediaElement = new StandInMediaElement();
  return { player, standInMediaElement, audioSourceSounds, reportPlainDateTimeMs };
}

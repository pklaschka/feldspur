// @vitest-environment happy-dom
/**
 * Volume in the room “Zeitachse” (`apps/desktop/src/renderer/rooms/timeline`, `sound/volumeRouting.ts`): a recording
 * sounds in the app with the gain, compressor and limiter the montage video gives it, and “Pegel messen” in the
 * sidebar measures the volume level that “automatisch” goes by. Players and Web Audio are stand-ins that remember
 * where each sound would go.
 */
import { type AppliedVolume, COMPRESSOR, LIMIT_DB } from "@feldspur/core/volume";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toWire } from "@feldspur/core/errors";
import { createFailure } from "../../../../src/renderer/gallery/errors.tsx";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { playback } from "../../../../src/renderer/platform/playback.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import {
  connectToEars,
  setEarVolumes,
} from "../../../../src/renderer/rooms/timeline/tasks/deviceClocks/stereoPairCheck/stereoPlayers.ts";
import { getStereoPair } from "../../../../src/renderer/rooms/timeline/model/stereoPair.ts";
import type { SessionView, SourceView, VolumeLevelsMeasurement, VolumeView } from "../../../../src/shared/api/index.ts";
import { click, closeApps, openApp, settleAfter } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";
import {
  getAppliedVolumeOfSource,
  getPlayableRecordings,
} from "../../../../src/renderer/model/playback/playableRecordings.ts";
import { applyVolume, releaseVolume, setListeningGain } from "../../../../src/renderer/sound/volumeRouting.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;
const COMPRESSOR_ON_ROUTE = `compressor ${COMPRESSOR.thresholdDb} dB 1:${COMPRESSOR.ratio}`;
const LIMITER_ON_ROUTE = `compressor ${LIMIT_DB} dB 1:20`;

describe("the volume a recording sounds with in the app", () => {
  it.each`
    volumeSetting                                                                    | volumeLevelDb | appliedVolume
    ${{ volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: false }}      | ${-26}        | ${{ gainDb: 6, isVolumeCompressed: false }}
    ${{ volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: true }}       | ${-26}        | ${{ gainDb: 6, isVolumeCompressed: true }}
    ${{ volumeMode: "manual", volumeManualGainDb: -4.5, isVolumeCompressed: false }} | ${-26}        | ${{ gainDb: -4.5, isVolumeCompressed: false }}
    ${{ volumeMode: "off", volumeManualGainDb: 12, isVolumeCompressed: true }}       | ${-26}        | ${null}
    ${{ volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: false }}      | ${null}       | ${null}
  `(
    "is what the montage video applies: $volumeSetting at $volumeLevelDb dBFS gives $appliedVolume",
    ({ volumeSetting, volumeLevelDb, appliedVolume }) => {
      const volume = createVolumeView({ volumeSetting, volumeLevelDb });
      expect(getAppliedVolumeOfSource({ volume })).toEqual(appliedVolume);
    },
  );

  it("is none for a file without sound", () => {
    expect(getAppliedVolumeOfSource({ volume: null })).toBeNull();
  });

  it("travels with every recording that can sound on the axis and with both sides of a pair", () => {
    // Given: the recorder is raised by 6 dB
    const sessionView = createViewWithVolume("a1", createVolumeView());

    // Then
    const recorder = getPlayableRecordings(sessionView).find((recording) => recording.sourceId === "a1")!;
    expect(recorder.appliedVolume).toEqual({ gainDb: 6, isVolumeCompressed: false });
    const pair = getStereoPair(
      { left: { sourceId: "a1", atMediaMs: 9_000 }, right: { sourceId: "v1", atMediaMs: 9_000 } },
      sessionView,
    )!;
    expect(pair.left.appliedVolume).toEqual({ gainDb: 6, isVolumeCompressed: false });
    expect(pair.right.appliedVolume).toBeNull();
  });
});

describe("the routing of a player through its volume", () => {
  let players: ReturnType<typeof standInForPlayersAndWebAudio>;
  beforeEach(() => {
    players = standInForPlayersAndWebAudio();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each`
    appliedVolume                                | route
    ${{ gainDb: 6, isVolumeCompressed: false }}  | ${["gain ×2.00", LIMITER_ON_ROUTE, "destination"]}
    ${{ gainDb: 6, isVolumeCompressed: true }}   | ${["gain ×2.00", COMPRESSOR_ON_ROUTE, LIMITER_ON_ROUTE, "destination"]}
    ${{ gainDb: 0, isVolumeCompressed: true }}   | ${[COMPRESSOR_ON_ROUTE, LIMITER_ON_ROUTE, "destination"]}
    ${{ gainDb: -6, isVolumeCompressed: false }} | ${["gain ×0.50", LIMITER_ON_ROUTE, "destination"]}
  `("sends a sound with $appliedVolume through $route", ({ appliedVolume, route }) => {
    // Given
    const player = document.createElement("audio");

    // When
    applyVolume(player, appliedVolume as AppliedVolume);

    // Then
    expect(players.getRouteOf(player)).toEqual(route);
  });

  it("leaves a player alone whose sound stays as it is in the file", () => {
    // Given
    const player = document.createElement("audio");

    // When
    applyVolume(player, null);

    // Then
    expect(players.createMediaElementSource).not.toHaveBeenCalled();
    expect(players.getRouteOf(player)).toEqual([]);
  });

  it("follows a changed setting without handing the player to Web Audio a second time", () => {
    // Given: a player that is raised and compressed
    const player = document.createElement("audio");
    applyVolume(player, { gainDb: 6, isVolumeCompressed: true });

    // When: the compressor is switched off, then the volume left unchanged
    applyVolume(player, { gainDb: 12, isVolumeCompressed: false });

    // Then
    expect(players.getRouteOf(player)).toEqual(["gain ×3.98", LIMITER_ON_ROUTE, "destination"]);

    // When
    applyVolume(player, null);

    // Then: the sound passes untouched, without the limiter
    expect(players.getRouteOf(player)).toEqual(["destination"]);
    expect(players.createMediaElementSource).toHaveBeenCalledTimes(1);
  });

  it("turns every sound down in Web Audio, a raised one behind the limiter", () => {
    // Given: one player that is raised, one that sounds as in the file
    const raisedPlayer = document.createElement("audio");
    applyVolume(raisedPlayer, { gainDb: 6, isVolumeCompressed: false });
    const plainPlayer = document.createElement("audio");
    applyVolume(plainPlayer, null);

    // When
    for (const player of [raisedPlayer, plainPlayer]) setListeningGain(player, 0.25);

    // Then: before the limiter it would make up for part of it
    expect(players.getRouteOf(raisedPlayer)).toEqual(["gain ×2.00", LIMITER_ON_ROUTE, "gain ×0.25", "destination"]);
    expect(players.getRouteOf(plainPlayer)).toEqual(["gain ×0.25", "destination"]);
    // And: the players themselves are left alone, because their own volume at 0 would make their position jump
    expect([raisedPlayer.volume, plainPlayer.volume]).toEqual([1, 1]);
  });

  it("takes a released player out of the audio graph", () => {
    // Given
    const player = document.createElement("audio");
    applyVolume(player, { gainDb: 6, isVolumeCompressed: false });

    // When
    releaseVolume(player);

    // Then: its sound leads nowhere any more
    expect(players.getRouteOf(player)).not.toContain("destination");
  });

  it("connects a released player again when it sounds again, without handing it to Web Audio a second time", () => {
    // Given: a raised player that was released
    const player = document.createElement("audio");
    applyVolume(player, { gainDb: 6, isVolumeCompressed: false });
    releaseVolume(player);

    // When
    applyVolume(player, { gainDb: 6, isVolumeCompressed: false });

    // Then
    expect(players.getRouteOf(player)).toEqual(["gain ×2.00", LIMITER_ON_ROUTE, "destination"]);
    expect(players.createMediaElementSource).toHaveBeenCalledTimes(1);
  });

  it("gives each of two recordings its own volume before its ear", () => {
    // Given: two players, one to each ear
    const leftPlayer = document.createElement("audio");
    const rightPlayer = document.createElement("video");
    connectToEars(leftPlayer, rightPlayer);
    expect(players.getRouteOf(leftPlayer)).toEqual(["pan -1", "destination"]);

    // When: the left one is raised, the right one stays as it is
    setEarVolumes(leftPlayer, rightPlayer, { left: { gainDb: 6, isVolumeCompressed: false }, right: null });

    // Then
    expect(players.getRouteOf(leftPlayer)).toEqual(["gain ×2.00", LIMITER_ON_ROUTE, "pan -1", "destination"]);
    expect(players.getRouteOf(rightPlayer)).toEqual(["pan 1", "destination"]);
  });
});

describe("listening in the room with the volume of the montage video", () => {
  let players: ReturnType<typeof standInForPlayersAndWebAudio>;
  beforeEach(() => {
    players = standInForPlayersAndWebAudio();
  });
  afterEach(() => {
    closeApps();
    resetRoomStores();
    playback.reset();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const getRoom = () => document.querySelector("main")!;
  const getButton = (within: Element, text: string) =>
    [...within.querySelectorAll("button")].find((button) => button.textContent === text);
  const getClockRow = (deviceLabel: string) =>
    [...getRoom().querySelectorAll("tbody tr")].find((row) => row.textContent.includes(deviceLabel))!;
  /** The players that were handed to Web Audio so far. */
  const getRoutedPlayers = () =>
    players.createMediaElementSource.mock.calls.map(([player]) => player as HTMLMediaElement);

  it("lets a recording on the axis sound with its gain while the axis plays", async () => {
    // Given: the recorder is raised by 6 dB, and the playhead is inside its recording
    const sessionView = createViewWithVolume("a1", createVolumeView());
    const recorder = sessionView.sources.find((source) => source.id === "a1")!;
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    await settleAfter(() => playback.seek(recorder.startPlainDateTimeMs! + 1_000));

    // When: the axis plays for a frame
    await settleAfter(() => playback.play());

    // Then: the one recording with a volume went through Web Audio, raised to double
    expect(getRoutedPlayers()).toHaveLength(1);
    const [player] = getRoutedPlayers();
    expect(player!.crossOrigin).toBe("anonymous");
    expect(players.getRouteOf(player!)).toEqual(["gain ×2.00", LIMITER_ON_ROUTE, "destination"]);

    // When: the axis stops, then: the player is out of the audio graph
    await settleAfter(() => playback.pause());
    expect(players.getRouteOf(player!)).not.toContain("destination");
  });

  it("lets the recording in “Anker setzen” sound with its gain, and takes it out of the audio graph as the flow closes", async () => {
    // Given: the phone's video is raised by 6 dB and comes first among its files, and its clock waits for an anchor
    const withVolume = createViewWithVolume("v3", createVolumeView());
    const sessionView: SessionView = {
      ...withVolume,
      sources: withVolume.sources.map((source) =>
        source.deviceId === "phone" && source.sourceKind === "photo"
          ? { ...source, deviceClockStartPlainDateTimeMs: null }
          : source,
      ),
      proposals: [],
    };
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // When
    await click(getButton(getClockRow("Handy Testperson A"), "Anker setzen"));

    // Then
    const player = getRoom().querySelector("video")!;
    expect(player.crossOrigin).toBe("anonymous");
    expect(players.getRouteOf(player)).toEqual(["gain ×2.00", LIMITER_ON_ROUTE, "destination"]);

    // When: the flow closes, then: the player is out of the audio graph
    await click(getButton(getRoom(), "Abbrechen"));
    expect(players.getRouteOf(player)).not.toContain("destination");
  });

  it("lets both recordings of a suggestion sound with their volumes in “Zur Kontrolle anhören”", async () => {
    // Given: the phone's video (right ear) is raised and compressed, the recorder (left ear) stays as it is
    const sessionView = createViewWithVolume(
      "v3",
      createVolumeView({ volumeSetting: { volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: true } }),
    );
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // When
    await click(getButton(getClockRow("Handy Testperson A"), "Anhören"));

    // Then
    expect(players.getRouteOf(getRoom().querySelector("video")!)).toEqual([
      "gain ×2.00",
      COMPRESSOR_ON_ROUTE,
      LIMITER_ON_ROUTE,
      "pan 1",
      "destination",
    ]);
    expect(players.getRouteOf(getRoom().querySelector("audio")!)).toEqual(["pan -1", "destination"]);
  });
});

describe("“Pegel messen” in the sidebar of a recording", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  const UNMEASURED = createVolumeView({ volumeLevelDb: null, isVolumeLevelMeasured: false, appliedGainDb: 0 });
  const VIEW_BEFORE_MEASURING = createViewWithVolume("v2", UNMEASURED);
  const VIEW_AFTER_MEASURING = createViewWithVolume("v2", createVolumeView());
  const getInspector = () => document.querySelector('aside[aria-label="Ausgewählte Datei"]')!;
  const getMeasureButton = () =>
    [...getInspector().querySelectorAll("button")].find((button) => button.textContent.startsWith("Pegel"));
  const getSource = (sessionView: SessionView): SourceView => sessionView.sources.find(({ id }) => id === "v2")!;

  it("is offered only while “automatisch” has no measured volume level to go by", async () => {
    // Given: a measured recording
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => VIEW_AFTER_MEASURING });

    // Then
    expect(getSource(VIEW_AFTER_MEASURING).volume!.isVolumeLevelMeasured).toBe(true);
    expect(getMeasureButton()).toBeUndefined();
  });

  it("is not offered for a volume set by hand, which needs no measurement", async () => {
    // Given
    const byHand = { ...UNMEASURED, volumeSetting: { ...UNMEASURED.volumeSetting, volumeMode: "manual" as const } };

    // When
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => createViewWithVolume("v2", byHand) });

    // Then
    expect(getMeasureButton()).toBeUndefined();
  });

  it("measures the level, rests meanwhile, and then says what follows, with the focus on that sentence", async () => {
    // Given: a measurement that takes a while
    const measurement = holdMeasurement();
    const measureVolumeLevel = vi.fn(() => measurement.promise);
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => VIEW_BEFORE_MEASURING, measureVolumeLevel });
    expect(getInspector().textContent).toContain("Der Pegel ist noch nicht gemessen.");

    // When
    getMeasureButton()!.focus();
    await click(getMeasureButton());

    // Then: it runs, and a second click starts no second measurement
    expect(getMeasureButton()!.textContent).toBe("Pegel wird gemessen …");
    expect(getMeasureButton()!.getAttribute("aria-disabled")).toBe("true");
    await click(getMeasureButton());
    expect(measureVolumeLevel).toHaveBeenCalledExactlyOnceWith("v2");

    // When: the level is there
    await settleAfter(() => measurement.resolve(VIEW_AFTER_MEASURING));

    // Then
    expect(getMeasureButton()).toBeUndefined();
    expect(getInspector().textContent).toContain("Die Aufnahme wird auf den Pegel der anderen gebracht: +6 dB.");
    expect(document.activeElement?.textContent).toContain("Gilt beim Anhören und im Montagevideo.");
  });

  it("leaves the focus alone when the person went on working outside the sidebar while it measured", async () => {
    // Given: a measurement that runs, and the focus moved on to a control of the time axis
    const measurement = holdMeasurement();
    await openApp(`${ROOM}?source=v2`, PROJECT, {
      getSession: async () => VIEW_BEFORE_MEASURING,
      measureVolumeLevel: () => measurement.promise,
    });
    getMeasureButton()!.focus();
    await click(getMeasureButton());
    const controlOutside = [...document.querySelectorAll<HTMLElement>("main button")].find(
      (button) => !getInspector().contains(button),
    )!;
    controlOutside.focus();

    // When: the level is there
    await settleAfter(() => measurement.resolve(VIEW_AFTER_MEASURING));

    // Then
    expect(getMeasureButton()).toBeUndefined();
    expect(document.activeElement).toBe(controlOutside);
  });

  it("still knows that it measures when the sidebar was closed and opened again meanwhile", async () => {
    // Given: a measurement under way
    const measurement = holdMeasurement();
    const measureVolumeLevel = vi.fn(() => measurement.promise);
    const { history } = await openApp(`${ROOM}?source=v2`, PROJECT, {
      getSession: async () => VIEW_BEFORE_MEASURING,
      measureVolumeLevel,
    });
    await click(getMeasureButton());

    // When: another file is looked at, then this one again
    await settleAfter(() => void history.push(`${ROOM}?source=v1`));
    await settleAfter(() => void history.push(`${ROOM}?source=v2`));

    // Then
    expect(getMeasureButton()!.textContent).toBe("Pegel wird gemessen …");

    // When: the level arrives, then: the sidebar shows it although another one asked for it
    await settleAfter(() => measurement.resolve(VIEW_AFTER_MEASURING));
    expect(getInspector().textContent).toContain("+6 dB");
  });

  it("says below the button why measuring failed, and offers it again", async () => {
    // Given
    const failure = createFailure("media/process.toolFailed", "outside", { tool: "ffmpeg" });
    const measureVolumeLevel = vi.fn().mockRejectedValue(failure);
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => VIEW_BEFORE_MEASURING, measureVolumeLevel });

    // When
    await click(getMeasureButton());

    // Then
    expect(getInspector().querySelector('[role="alert"]')?.textContent).toContain(
      "ffmpeg konnte eine Datei nicht verarbeiten.",
    );
    expect(getMeasureButton()!.textContent).toBe("Pegel messen");
    expect(getMeasureButton()!.getAttribute("aria-disabled")).toBeNull();
  });

  it("says that Feldspur measures by itself, and measures every file of the session at once, showing how far it is", async () => {
    // Given: a measurement of all files that takes a while
    let finishMeasuring: () => void = () => {};
    const measureVolumeLevels = vi.fn(
      () =>
        new Promise<{ sessionView: SessionView; failed: null }>((resolve) => {
          finishMeasuring = () => resolve({ sessionView: VIEW_AFTER_MEASURING, failed: null });
        }),
    );
    let tellProgress: (measurement: VolumeLevelsMeasurement) => void = () => {};
    const onVolumeLevelsMeasurement = vi.fn((listener: typeof tellProgress) => {
      tellProgress = listener;
      return () => {};
    });
    await openApp(`${ROOM}?source=v2`, PROJECT, {
      getSession: async () => VIEW_BEFORE_MEASURING,
      measureVolumeLevels,
      onVolumeLevelsMeasurement,
    });
    const getProgressBar = () => getInspector().querySelector("progress");
    const getMeasureAllButton = () =>
      [...getInspector().querySelectorAll("button")].find((button) => button.textContent.startsWith("Alle"));
    expect(getInspector().textContent).toContain("Feldspur misst ihn von selbst vor dem Ausgeben");

    // When
    await click(getMeasureAllButton());

    // Then: it measures this session, rests meanwhile, and a second click starts nothing
    expect(getMeasureAllButton()!.textContent).toBe("Alle werden gemessen …");
    await click(getMeasureAllButton());
    expect(measureVolumeLevels).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    // Before the first report, the bar only says that something runs
    expect(getProgressBar()!.hasAttribute("value")).toBe(false);

    // When: the main process is at the second of three files
    await settleAfter(() => tellProgress({ sessionId: SESSION_ID, done: 1, total: 3, fileName: "zoom.wav" }));

    // Then: the bar and the line below it say how far it is
    expect(getProgressBar()!.value).toBeCloseTo(1 / 3);
    expect(getInspector().textContent).toContain("Aufnahme 2 von 3 · zoom.wav");

    // When: the levels are there, then: the buttons are gone, and the focus is on the sentence with the result
    await settleAfter(() => finishMeasuring());
    expect(getMeasureAllButton()).toBeUndefined();
    expect(getProgressBar()).toBeNull();
    expect(getInspector().textContent).toContain("+6 dB");
    expect(document.activeElement?.textContent).toContain("Gilt beim Anhören und im Montagevideo.");
  });

  it("says which files “Alle Dateien messen” could not read, and keeps what it measured", async () => {
    // Given: one of two files cannot be read
    const failed = toWire(createFailure("main/ipc/sync.volumeLevelsNotMeasured", "outside", { count: 1, total: 2 }));
    const measureVolumeLevels = vi.fn().mockResolvedValue({ sessionView: VIEW_BEFORE_MEASURING, failed });
    await openApp(`${ROOM}?source=v2`, PROJECT, { getSession: async () => VIEW_BEFORE_MEASURING, measureVolumeLevels });

    // When
    await click([...getInspector().querySelectorAll("button")].find((button) => button.textContent.startsWith("Alle")));

    // Then
    expect(getInspector().querySelector('[role="alert"]')?.textContent).toContain(
      "Eine von 2 Aufnahmen ließ sich nicht messen.",
    );
  });
});

/** The volume of a recording as the view carries it; by default automatic, measured at −26 dBFS, so raised by 6 dB. */
function createVolumeView(more: Partial<VolumeView> = {}): VolumeView {
  return {
    volumeSetting: { volumeMode: "auto", volumeManualGainDb: 0, isVolumeCompressed: false },
    volumeLevelDb: -26,
    isVolumeLevelMeasured: true,
    appliedGainDb: 6,
    ...more,
  };
}

/** The session of the fixtures with the given volume on one of its recordings. */
function createViewWithVolume(sourceId: string, volume: VolumeView): SessionView {
  return {
    ...SESSION_VIEW,
    sources: SESSION_VIEW.sources.map((source) => (source.id === sourceId ? { ...source, volume } : source)),
  };
}

/** A measurement that ends when the test says so. */
function holdMeasurement(): { promise: Promise<SessionView>; resolve: (sessionView: SessionView) => void } {
  let resolve: (sessionView: SessionView) => void = () => {};
  const promise = new Promise<SessionView>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve: (sessionView) => resolve(sessionView) };
}

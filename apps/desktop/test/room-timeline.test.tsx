// @vitest-environment happy-dom
/**
 * Room “Zeitachse” (`apps/desktop/src/renderer/rooms/timeline`): the arithmetic of the axis (axisRange, zoom, ruler),
 * what lies on which track, where the arrow keys lead, and the room as the user meets it.
 */
import { addDays, MINUTE_DURATION_MS, toPlainTimeString } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../src/renderer/gallery/fixtures.ts";
import { getSessionPlainDateTimeMs } from "../src/renderer/gallery/material-fixture.ts";
import { DIARY_VIEW_WITH_OVERLAPPING_DIARY_ENTRIES } from "../src/renderer/gallery/timeline-diary-fixture.ts";
import { runCommand } from "../src/renderer/commands/index.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { playback, resetRoomStores } from "../src/renderer/platform/index.ts";
import {
  clampPxPerMinute,
  findPlainTimeInAxisRange,
  getAxisWidthPx,
  getFitPxPerMinute,
  getPxPerMinuteAtSliderFraction,
  getWheelZoomFactor,
  getZoomRange,
  MAX_PX_PER_MINUTE,
  toSliderFraction,
} from "../src/renderer/rooms/timeline/axis.ts";
import {
  clampEdgePlainDateTimeMs,
  EDGE_LARGE_STEP_DURATION_MS,
  EDGE_STEP_DURATION_MS,
  findEdgeStepDurationMs,
} from "../src/renderer/rooms/timeline/episodes.ts";
import { getEnvelopeShape, LOUDNESS_STEP_DB, MAX_LOUDNESS } from "../src/renderer/session/envelope.ts";
import { packEnvelope, unpackEnvelope } from "../../../packages/media/src/audio.ts";
import { getOpenTarget } from "../src/renderer/rooms/timeline/open.ts";
import { TIMELINE_COMMANDS } from "../src/renderer/rooms/timeline/commands.ts";
import { applyTimelineEvent, getHeardRecordings, type TimelineState } from "../src/renderer/rooms/timeline/store.ts";
import {
  findItemIdForKey,
  getTracks,
  isItemMoveKey,
  type TimelineItem,
} from "../src/renderer/rooms/timeline/tracks.ts";
import { click, closeApps, fire, leave, openApp, settleAfter, type } from "./shell-app.tsx";
import {
  getAxisRange,
  getContentRange,
  getOverviewTickStepDurationMs,
  getPlainDateTimeMsAtAxisFraction,
  getAxisFraction,
  getTickPlainDateTimeMsList,
  toHourMinutePlainTimeString,
  formatPercent,
} from "../src/renderer/session/axisRange.ts";
import {
  findRecordingsAt,
  getPlayableRecordings,
  stopSounds,
  syncSounds,
  type Sound,
} from "../src/renderer/session/sounds.ts";

const sessionView = SESSION_VIEW;
const ROOM = `/session/${SESSION_ID}/timeline`;
const axisRange = getAxisRange(sessionView)!;
const tracks = getTracks(sessionView, axisRange);

describe("range of the axis", () => {
  it("spans everything with a position, with room on both sides, on round five minutes", () => {
    // When
    const contentRange = getContentRange(sessionView)!;

    // Then
    expect(axisRange.startPlainDateTimeMs).toBeLessThan(contentRange.startPlainDateTimeMs);
    expect(axisRange.endPlainDateTimeMs).toBeGreaterThan(contentRange.endPlainDateTimeMs);
    expect(axisRange.startPlainDateTimeMs % (5 * MINUTE_DURATION_MS)).toBe(0);
    expect(axisRange.endPlainDateTimeMs % (5 * MINUTE_DURATION_MS)).toBe(0);
  });

  it("is missing while nothing has a position", () => {
    // Given
    const sources = sessionView.sources.map((source) => ({
      ...source,
      startPlainDateTimeMs: null,
      endPlainDateTimeMs: null,
    }));

    // Then
    expect(getAxisRange({ ...sessionView, sources, diaryEntries: [] })).toBeNull();
  });

  it("turns a moment into a fraction of the axis and back", () => {
    // Given
    const momentPlainDateTimeMs = getSessionPlainDateTimeMs(11, 0);

    // When
    const axisFraction = getAxisFraction(axisRange, momentPlainDateTimeMs);

    // Then
    expect(axisFraction).toBeGreaterThan(0);
    expect(axisFraction).toBeLessThan(1);
    expect(getPlainDateTimeMsAtAxisFraction(axisRange, axisFraction)).toBeCloseTo(momentPlainDateTimeMs, 3);
    expect(formatPercent(0.123456789)).toBe("12.3456789%");
    expect(toHourMinutePlainTimeString(momentPlainDateTimeMs)).toBe("11:00");
  });
});

describe("zoom of the axis", () => {
  const hourRange = { startPlainDateTimeMs: 0, endPlainDateTimeMs: 60 * MINUTE_DURATION_MS };

  it("fits the whole axis into the visible width and never zooms further out", () => {
    // When
    const fitPxPerMinute = getFitPxPerMinute(hourRange, 600);

    // Then
    expect(fitPxPerMinute).toBe(10);
    expect(clampPxPerMinute(2, getZoomRange(hourRange, 600))).toBe(fitPxPerMinute);
    expect(clampPxPerMinute(100_000, getZoomRange(hourRange, 600))).toBe(MAX_PX_PER_MINUTE);
  });

  it("makes the axis as wide as its minutes take at the zoom", () => {
    // Then
    expect(getAxisWidthPx(hourRange, 10)).toBe(600);
  });

  it("zooms in when the wheel turns away from the user, and faster for a pinch", () => {
    // When
    const wheelIn = getWheelZoomFactor(-100, WheelEvent.DOM_DELTA_PIXEL, false, 800);
    const wheelOut = getWheelZoomFactor(100, WheelEvent.DOM_DELTA_PIXEL, false, 800);
    const pinchIn = getWheelZoomFactor(-100, WheelEvent.DOM_DELTA_PIXEL, true, 800);

    // Then
    expect(wheelIn).toBeGreaterThan(1);
    expect(wheelOut).toBeLessThan(1);
    expect(wheelIn * wheelOut).toBeCloseTo(1);
    expect(pinchIn).toBeGreaterThan(wheelIn);
  });

  it("names only a handful of times on the minimap, however long the session is", () => {
    // Given
    const tenHourRange = { startPlainDateTimeMs: 0, endPlainDateTimeMs: 10 * 60 * MINUTE_DURATION_MS };

    // Then
    expect(getOverviewTickStepDurationMs(hourRange)).toBe(15 * MINUTE_DURATION_MS);
    expect(getOverviewTickStepDurationMs(tenHourRange)).toBe(120 * MINUTE_DURATION_MS);
    for (const dayCount of [9, 100, 3 * 365, 60 * 365]) {
      const longRange = { startPlainDateTimeMs: 0, endPlainDateTimeMs: dayCount * 24 * 60 * MINUTE_DURATION_MS };
      const tickStepDurationMs = getOverviewTickStepDurationMs(longRange);
      expect(getTickPlainDateTimeMsList(longRange, tickStepDurationMs).length).toBeLessThanOrEqual(8);
    }
  });

  it("maps the slider to the zoom and back, from “everything fits” to closest", () => {
    // Given
    const zoomRange = getZoomRange(hourRange, 600);

    // Then
    expect(getPxPerMinuteAtSliderFraction(0, zoomRange)).toBeCloseTo(10);
    expect(getPxPerMinuteAtSliderFraction(1, zoomRange)).toBeCloseTo(MAX_PX_PER_MINUTE);
    expect(toSliderFraction(getPxPerMinuteAtSliderFraction(0.4, zoomRange), zoomRange)).toBeCloseTo(0.4);
  });
});

describe("tracks of the axis", () => {
  it("puts the reference clock first and gives every device its track", () => {
    // Then
    expect(tracks[0]!.device?.isReference).toBe(true);
    expect(tracks[0]!.deviceClockState?.kind).toBe("reference");
    expect(tracks.map((track) => track.device?.label).toSorted()).toEqual(
      sessionView.allDevices.map((device) => device.label).toSorted(),
    );
  });

  it("draws recordings as bars, photos as moments and the diary by its diary entries, in the order of time", () => {
    // When
    const tripod = getTrackOfDevice("Kamera Stativ");
    const camera = getTrackOfDevice("Fotos Gehege");
    const diary = getTrackOfDevice("Tagebuch");

    // Then
    expect(getItemKinds(tripod.timelineItems)).toEqual(["recording"]);
    expect(getItemKinds(camera.timelineItems)).toEqual(["moment"]);
    expect(diary.timelineItems.map((item) => item.id)).toEqual(["diary-entry-e2"]);
    for (const track of tracks) {
      const startAxisFractions = track.timelineItems.map((item) => item.startAxisFraction);
      expect(startAxisFractions).toEqual(startAxisFractions.toSorted((a, b) => a - b));
    }
  });

  it("puts a diary entry without a scan on the diary's track, or on the track without a device if there is no diary", () => {
    // Given: an entry without a scan that has a time
    const diaryEntryWithoutScan = {
      ...sessionView.diaryEntries[0]!,
      id: "e9",
      diaryEntryNumberInSession: 3,
      label: "T · 3",
      frames: [],
    };
    const sessionViewWithDiaryEntry: SessionView = {
      ...sessionView,
      diaryEntries: [...sessionView.diaryEntries, diaryEntryWithoutScan],
    };
    // When: the session has a diary device, then the entry lies on its track, without a file
    const diaryTrack = getTracks(sessionViewWithDiaryEntry, axisRange).find(
      (track) => track.device?.sourceKind === "diary",
    )!;
    expect(diaryTrack.timelineItems.find((item) => item.id === "diary-entry-e9")).toMatchObject({ source: null });
    // When: the session has no diary device, then the entry gets the track of the files without a device
    const sessionViewWithoutDiary: SessionView = {
      ...sessionViewWithDiaryEntry,
      allDevices: sessionView.allDevices.filter((device) => device.sourceKind !== "diary"),
      sources: sessionView.sources.filter((source) => source.sourceKind !== "diary"),
      diaryEntries: [diaryEntryWithoutScan],
    };
    const tracksWithoutDiary = getTracks(sessionViewWithoutDiary, axisRange);
    expect(tracksWithoutDiary.at(-1)).toMatchObject({ device: null });
    expect(tracksWithoutDiary.at(-1)!.timelineItems.map((item) => item.id)).toEqual(["diary-entry-e9"]);
  });

  it("gives the label of a diary entry room only behind the noted-at line of the diary entry noted before it", () => {
    // Given: the made-up diary with three more entries noted at 10:26, 10:29 and 10:33, each looking back 15 minutes
    const diaryAxisRange = getAxisRange(DIARY_VIEW_WITH_OVERLAPPING_DIARY_ENTRIES)!;
    const getNotedAtAxisFraction = (minute: number) =>
      getAxisFraction(diaryAxisRange, getSessionPlainDateTimeMs(10, minute));

    // When
    const diaryEntryItems = getTracks(DIARY_VIEW_WITH_OVERLAPPING_DIARY_ENTRIES, diaryAxisRange)
      .flatMap((track) => track.timelineItems)
      .filter((item) => item.kind === "diaryEntry");
    const getLabelStartOf = (diaryEntryId: string) =>
      diaryEntryItems.find((item) => item.id === `diary-entry-${diaryEntryId}`)!.labelStartAxisFraction;

    // Then: the first entry has all its length, the others start behind the line before them
    expect(getLabelStartOf("e1")).toBeCloseTo(getNotedAtAxisFraction(8 - 15));
    expect(getLabelStartOf("e-close-0")).toBeCloseTo(getNotedAtAxisFraction(23));
    expect(getLabelStartOf("e-close-1")).toBeCloseTo(getNotedAtAxisFraction(26));
    expect(getLabelStartOf("e-close-2")).toBeCloseTo(getNotedAtAxisFraction(29));
  });

  it("leaves files without a time off the axis but keeps them with the track of their device", () => {
    // Given
    const untimedSource = sessionView.sources.find(
      (source) => source.startPlainDateTimeMs === null && source.sourceKind !== "diary",
    )!;
    const track = tracks.find((candidate) => candidate.sources.includes(untimedSource))!;

    // Then
    expect(track.timelineItems.some((item) => item.id === untimedSource.id)).toBe(false);
  });
});

describe("arrow keys on the axis", () => {
  const tripod = getTrackOfDevice("Kamera Stativ");
  const [first, second] = tripod.timelineItems;

  it("walk along the track and stop at its ends", () => {
    // Then
    expect(findItemIdForKey(tracks, first!.id, "ArrowRight")).toBe(second!.id);
    expect(findItemIdForKey(tracks, second!.id, "ArrowLeft")).toBe(first!.id);
    expect(findItemIdForKey(tracks, first!.id, "ArrowLeft")).toBeNull();
    expect(findItemIdForKey(tracks, first!.id, "End")).toBe(tripod.timelineItems.at(-1)!.id);
    expect(findItemIdForKey(tracks, tripod.timelineItems.at(-1)!.id, "Home")).toBe(first!.id);
  });

  it("change to the item nearest in time on the next track that holds anything", () => {
    // When
    const itemIdBelow = findItemIdForKey(tracks, first!.id, "ArrowDown")!;

    // Then
    const trackIndex = tracks.findIndex((track) => track.timelineItems.some((item) => item.id === itemIdBelow));
    expect(trackIndex).toBeGreaterThan(tracks.indexOf(tripod));
    expect(findItemIdForKey(tracks, tracks[0]!.timelineItems[0]!.id, "ArrowUp")).toBeNull();
  });

  it("are told apart from other keys", () => {
    // Then
    expect(["ArrowUp", "Home", "End"].every(isItemMoveKey)).toBe(true);
    expect(isItemMoveKey("a")).toBe(false);
    expect(isItemMoveKey("toString")).toBe(false);
  });
});

describe("time typed at the playhead", () => {
  it("finds the moment on the axis, on the second day where an axis runs past midnight", () => {
    // Given
    const overnightRange = {
      startPlainDateTimeMs: getSessionPlainDateTimeMs(22, 0),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(22, 0) + 4 * 60 * MINUTE_DURATION_MS,
    };

    // Then
    expect(findPlainTimeInAxisRange(axisRange, "11:00", null)).toBe(getSessionPlainDateTimeMs(11, 0));
    expect(findPlainTimeInAxisRange(axisRange, "11:00:30", null)).toBe(getSessionPlainDateTimeMs(11, 0, 30));
    expect(findPlainTimeInAxisRange(overnightRange, "01:00", null)).toBe(
      getSessionPlainDateTimeMs(22, 0) + 3 * 60 * MINUTE_DURATION_MS,
    );
  });

  it("stays on the day the playhead stands on, where the axis reaches the time on it", () => {
    // Given: an axis over a year, and the playhead at 9:00 a hundred days after its start
    const dayDurationMs = 24 * 60 * MINUTE_DURATION_MS;
    const yearRange = {
      startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 0),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 0) + 365 * dayDurationMs,
    };
    const playheadPlainDateTimeMs = getSessionPlainDateTimeMs(9, 0) + 100 * dayDurationMs;

    // Then
    expect(findPlainTimeInAxisRange(yearRange, "11:00", playheadPlainDateTimeMs)).toBe(
      getSessionPlainDateTimeMs(11, 0) + 100 * dayDurationMs,
    );
    // The first day of the axis begins only at 10:00.
    expect(findPlainTimeInAxisRange(yearRange, "09:00", getSessionPlainDateTimeMs(12, 0))).toBe(
      getSessionPlainDateTimeMs(9, 0) + dayDurationMs,
    );
  });

  it("finds nothing for a time the axis never reaches, or for text that is no time", () => {
    // Then
    expect(findPlainTimeInAxisRange(axisRange, "03:00", null)).toBeNull();
    expect(findPlainTimeInAxisRange(axisRange, "soon", null)).toBeNull();
  });
});

describe("sounds under the playhead", () => {
  /** A stand-in for a media element that notes what was asked of it. */
  const createFakeSound = () => {
    const sound = {
      currentTime: 0,
      paused: true,
      hasFile: true,
      playCount: 0,
      play: async () => {
        sound.playCount += 1;
        sound.paused = false;
      },
      pause: () => {
        sound.paused = true;
      },
      removeAttribute: () => {
        sound.hasFile = false;
      },
      load: () => {},
    };
    return sound;
  };
  /** A stand-in for a media element whose file cannot play. */
  const createBrokenSound = () => {
    const sound = createFakeSound();
    sound.play = async () => {
      sound.playCount += 1;
      throw new DOMException("No file", "NotSupportedError");
    };
    return sound;
  };
  const recordings = getPlayableRecordings(sessionView);
  const recorder = recordings.find((recording) => recording.sourceId === "a1")!;

  it("takes audio and video with a length, and nothing else", () => {
    // Then
    const kinds = new Set(
      recordings.map((recording) => sessionView.sources.find((source) => source.id === recording.sourceId)!.sourceKind),
    );
    expect([...kinds].toSorted()).toEqual(["audio", "video"]);
    expect(findRecordingsAt(recordings, recorder.startPlainDateTimeMs - 1)).not.toContain(recorder);
    expect(findRecordingsAt(recordings, recorder.startPlainDateTimeMs)).toContain(recorder);
    expect(findRecordingsAt(recordings, recorder.endPlainDateTimeMs)).not.toContain(recorder);
  });

  it("starts every recording under the playhead at the matching point of its file", () => {
    // Given
    const sounds = new Map<string, Sound>();
    const positionPlainDateTimeMs = recorder.startPlainDateTimeMs + 90_000;

    // When
    syncSounds(sounds, recordings, positionPlainDateTimeMs, createFakeSound);

    // Then
    expect([...sounds.keys()].toSorted()).toEqual(
      findRecordingsAt(recordings, positionPlainDateTimeMs)
        .map((recording) => recording.sourceId)
        .toSorted(),
    );
    expect(sounds.get("a1")).toMatchObject({ currentTime: 90, paused: false });
  });

  it("leaves a sound alone that keeps step, sets one anew that drifted, and stops what the playhead left", () => {
    // Given
    const sounds = new Map<string, Sound>();
    syncSounds(sounds, [recorder], recorder.startPlainDateTimeMs + 10_000, createFakeSound);
    const sound = sounds.get("a1")!;

    // When the sound is 0.1 s behind
    sound.currentTime = 10;
    syncSounds(sounds, [recorder], recorder.startPlainDateTimeMs + 10_100, createFakeSound);
    // Then
    expect(sound.currentTime).toBe(10);

    // When it is 2 s behind
    syncSounds(sounds, [recorder], recorder.startPlainDateTimeMs + 12_000, createFakeSound);
    // Then
    expect(sound.currentTime).toBe(12);

    // When the playhead leaves the recording
    syncSounds(sounds, [recorder], recorder.endPlainDateTimeMs + 1, createFakeSound);
    // Then it is stopped and lets go of its file
    expect(sound).toMatchObject({ paused: true, hasFile: false });
    expect(sounds.size).toBe(0);
  });

  it("tries a file that cannot play once, not again at every frame", async () => {
    // Given
    const sounds = new Map<string, Sound>();
    syncSounds(sounds, [recorder], recorder.startPlainDateTimeMs, createBrokenSound);
    const sound = sounds.get("a1") as ReturnType<typeof createBrokenSound>;
    await Promise.resolve();

    // When the next frames come
    syncSounds(sounds, [recorder], recorder.startPlainDateTimeMs + 20, createBrokenSound);
    syncSounds(sounds, [recorder], recorder.startPlainDateTimeMs + 2_000, createBrokenSound);

    // Then
    expect(sound.playCount).toBe(1);
    expect(sound.paused).toBe(true);
  });

  it("stops everything at once", () => {
    // Given
    const sounds = new Map<string, Sound>();
    syncSounds(sounds, [recorder], recorder.startPlainDateTimeMs, createFakeSound);
    const sound = sounds.get("a1")!;

    // When
    stopSounds(sounds);

    // Then
    expect(sound).toMatchObject({ paused: true, hasFile: false });
    expect(sounds.size).toBe(0);
  });
});

describe("envelope of a recording", () => {
  it("keeps the loudest value of every stretch, as a fraction of the highest loudness", () => {
    // Given
    const data = Uint8Array.from([0, 250, 10, 20, 125, 0]);

    // Then
    expect(getEnvelopeShape(data, 3)).toEqual([1, 0.08, 0.5]);
    expect(getEnvelopeShape(data, 100)).toHaveLength(6);
    expect(getEnvelopeShape(new Uint8Array(), 100)).toEqual([]);
  });

  it("reads the values on the scale the main process stores them in", () => {
    expect(packEnvelope({ rate: 1, db: Float32Array.of(0) })[0]).toBe(MAX_LOUDNESS);
    const [firstDb, secondDb] = unpackEnvelope(Uint8Array.of(100, 101)).db;
    expect(secondDb! - firstDb!).toBeCloseTo(LOUDNESS_STEP_DB, 4);
  });
});

describe("double click on an item", () => {
  const findTimelineItem = (itemId: string) =>
    tracks.flatMap((track) => track.timelineItems).find((item) => item.id === itemId)!;
  /** An item of the axis that is a file; the test fails if it is a diary entry or missing. */
  const findFileItem = (itemId: string) => {
    const item = findTimelineItem(itemId);
    if (item?.kind !== "recording" && item?.kind !== "moment") return expect.unreachable("a file on the axis");
    return item;
  };

  it("opens a recording for transcribing at the point under the playhead", () => {
    // Given
    const recording = findFileItem("v2");
    const startPlainDateTimeMs = recording.source.startPlainDateTimeMs!;

    // Then
    expect(getOpenTarget(recording, startPlainDateTimeMs + 61_000)).toEqual({
      room: "transcription",
      search: { source: "v2", at: 61_000 },
    });
    expect(getOpenTarget(recording, startPlainDateTimeMs - 1).search.at).toBe(0);
    expect(getOpenTarget(recording, null).search.at).toBe(0);
  });

  it("opens a diary entry in the task “Tagebuch” and shows a photo in the material", () => {
    // Given
    const photo = tracks.flatMap((track) => track.timelineItems).find((item) => item.kind === "moment")!;

    // Then
    expect(getOpenTarget(findTimelineItem("diary-entry-e2"), null)).toEqual({
      room: "timeline",
      task: "diary",
      search: { diaryEntry: "e2" },
    });
    expect(getOpenTarget(photo, null)).toEqual({ room: "material", search: { source: photo.id } });
  });

  it("shows a file with a length that is neither sound nor video in the material", () => {
    // Given: a GPS track lies on the axis as a bar, like a recording
    const recording = findFileItem("v2");
    const gpsTrack = { ...recording, id: "g1", source: { ...recording.source, id: "g1", sourceKind: "gps" as const } };

    // Then
    expect(getOpenTarget(gpsTrack, recording.source.startPlainDateTimeMs!)).toEqual({
      room: "material",
      search: { source: "g1" },
    });
  });
});

describe("boundary of an episode", () => {
  const episode = {
    index: 1,
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 2),
    endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 58),
    sourceLabels: [],
  };

  it("moves by ten seconds with an arrow key, by a minute with Shift, and not with other keys", () => {
    expect(findEdgeStepDurationMs("ArrowRight", false)).toBe(EDGE_STEP_DURATION_MS);
    expect(findEdgeStepDurationMs("ArrowLeft", true)).toBe(-EDGE_LARGE_STEP_DURATION_MS);
    expect(findEdgeStepDurationMs("ArrowUp", false)).toBeNull();
  });

  it("stays on the axis and on its own side of the other boundary", () => {
    // When
    const startPulledPastEnd = clampEdgePlainDateTimeMs(
      episode,
      "start",
      episode.endPlainDateTimeMs + MINUTE_DURATION_MS,
      axisRange,
    );
    const endPulledOffAxis = clampEdgePlainDateTimeMs(
      episode,
      "end",
      axisRange.endPlainDateTimeMs + MINUTE_DURATION_MS,
      axisRange,
    );
    const startMovedInward = clampEdgePlainDateTimeMs(
      episode,
      "start",
      episode.startPlainDateTimeMs + MINUTE_DURATION_MS,
      axisRange,
    );

    // Then
    expect(startPulledPastEnd).toBeLessThan(episode.endPlainDateTimeMs);
    expect(endPulledOffAxis).toBe(axisRange.endPlainDateTimeMs);
    expect(startMovedInward).toBe(episode.startPlainDateTimeMs + MINUTE_DURATION_MS);
  });
});

describe("what the room remembers", () => {
  it("keeps where the axis stood when the room is left", () => {
    // Given
    const state: TimelineState = {
      rememberedViewport: null,
      lastOpenTaskId: "clocks",
      isTaskPanelCollapsed: false,
      taskPanelFlow: null,
      pendingAnchor: null,
      anchorFlowPlayedFileId: null,
      justSyncedDeviceIds: [],
      onlyHeardSourceId: null,
    };
    const rememberedViewport = { pxPerMinute: 12, startPlainDateTimeMs: getSessionPlainDateTimeMs(11, 0) };

    // When
    applyTimelineEvent(state, { type: "rememberViewport", rememberedViewport });

    // Then
    expect(state.rememberedViewport).toEqual(rememberedViewport);
  });
});

describe("the recordings the axis lets sound", () => {
  const playableRecordings = getPlayableRecordings(sessionView);

  it("are all that can sound while none is chosen under “Ton hören von”", () => {
    expect(getHeardRecordings(playableRecordings, null)).toEqual(playableRecordings);
  });

  it("are the chosen one alone, with the volume that applies to it", () => {
    // Given: the recorder, made quieter
    const quietRecorder = {
      ...playableRecordings.find((recording) => recording.sourceId === "a1")!,
      appliedVolume: 0.5,
    };
    const recordings = playableRecordings.map((recording) => (recording.sourceId === "a1" ? quietRecorder : recording));

    // Then
    expect(getHeardRecordings(recordings, "a1")).toEqual([quietRecorder]);
  });

  it("are none while the chosen recording cannot sound", () => {
    expect(getHeardRecordings(playableRecordings, "not-a-recording")).toEqual([]);
  });
});

describe("room “Zeitachse”", () => {
  beforeEach(() => setLocale("de"));
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });
  const getTimelineItemButton = (itemId: string) => document.querySelector<HTMLElement>(`[data-item-id="${itemId}"]`)!;

  it("shows a track per device under “Gerät und Uhr” and says how each clock stands", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // Then
    const deviceNames = [...document.querySelectorAll("main li h3")].map((heading) => heading.textContent);
    expect(deviceNames).toEqual(tracks.map((track) => track.device!.label));
    expect(document.querySelector("main")!.textContent).toContain("Gerät und Uhr");
    expect(document.querySelector("main li")!.textContent).toContain("Referenzuhr");
    expect(getTimelineItemButton("v1").getAttribute("aria-label")).toContain("V-01, C0001.MP4");
    expect(document.querySelector('[role="scrollbar"]')!.getAttribute("aria-valuetext")).toMatch(/^Sichtbar von /);
  });

  it("selects the clicked item, carries it in the address, and lets Tab reach only one item", async () => {
    // Given
    const app = await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // When
    await click(getTimelineItemButton("v2"));

    // Then
    expect(app.history.location.search).toContain("source=v2");
    expect(getTimelineItemButton("v2").getAttribute("aria-current")).toBe("true");
    expect(document.querySelectorAll('main [data-item-id][tabindex="0"]')).toHaveLength(1);
  });

  it("moves the focus along the track with the arrow keys", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    await settleAfter(() => getTimelineItemButton("v1").focus());

    // When
    await fire(getTimelineItemButton("v1"), new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));

    // Then
    expect(document.activeElement).not.toBe(getTimelineItemButton("v1"));
    expect(document.activeElement?.closest("li")).toBe(getTimelineItemButton("v1").closest("li"));
  });

  it("puts the playhead where the time typed above the axis says, and shows it there", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const field = document.querySelector<HTMLInputElement>('main input[inputmode="numeric"]')!;

    // When
    await type(field, "110000");
    await leave(field);

    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(getSessionPlainDateTimeMs(11, 0));
    expect(field.value).toBe("11:00:00");
    expect(document.querySelectorAll("main [data-playhead]:not([hidden])")).toHaveLength(2);
  });

  it("starts and stops playing with the button, which then names what it does", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const getPlaybackButton = () => document.querySelector<HTMLElement>('main button[aria-keyshortcuts="Space"]')!;

    // When
    await click(getPlaybackButton());

    // Then
    expect(playback.get().playing).toBe(true);
    expect(getPlaybackButton().textContent).toContain("Anhalten");

    // When
    await click(getPlaybackButton());

    // Then
    expect(playback.get().playing).toBe(false);
    expect(getPlaybackButton().textContent).toContain("Abspielen");
  });

  it("leaves the playhead where it stands when the time field is left without typing", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const field = document.querySelector<HTMLInputElement>('main input[inputmode="numeric"]')!;
    const positionPlainDateTimeMs = getSessionPlainDateTimeMs(11, 0, 30) + 500;
    await settleAfter(() => playback.seek(positionPlainDateTimeMs));

    // When
    await settleAfter(() => field.focus());
    await leave(field);

    // Then
    expect(playback.get().positionPlainDateTimeMs).toBe(positionPlainDateTimeMs);
    expect(field.value).toBe("11:00:30");
  });

  it("puts the playhead where a click on the tracks lands, but not for a click on a track's header", async () => {
    // Given: tracks 800 px wide behind headers 200 px wide, the whole axis in view
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const scroller = document.querySelector<HTMLElement>('main section[aria-label="Zeitachse"] > div')!;
    const header = scroller.querySelector<HTMLElement>("[data-track-header]")!;
    Object.defineProperty(scroller, "clientWidth", { configurable: true, value: 1000 });
    Object.defineProperty(header, "offsetWidth", { configurable: true, value: 200 });
    await fire(scroller, new Event("scroll"));
    const axisRange = getAxisRange(sessionView)!;
    const middlePlainDateTimeMs = getPlainDateTimeMsAtAxisFraction(axisRange, 0.5);
    const startPlainDateTimeMs = playback.get().positionPlainDateTimeMs;

    // When: a click on a header whose open menu reaches over the tracks
    await fire(header, new MouseEvent("click", { bubbles: true, clientX: 600 }));

    // Then: the playhead stays
    expect(playback.get().positionPlainDateTimeMs).toBe(startPlainDateTimeMs);

    // When: a click in the middle of the tracks
    await fire(scroller, new MouseEvent("click", { bubbles: true, clientX: 600 }));

    // Then: the playhead is in the middle of the axis, and the time field says so
    expect(playback.get().positionPlainDateTimeMs).toBe(middlePlainDateTimeMs);
    expect(document.querySelector<HTMLInputElement>('main input[inputmode="numeric"]')!.value).toBe(
      toPlainTimeString(middlePlainDateTimeMs),
    );
  });

  it.each`
    zoomSliderPercentage
    ${"0"}
    ${"50"}
    ${"100"}
  `(
    "draws no more times and lines for files years apart than one window holds (zoom at $zoomSliderPercentage %)",
    async ({ zoomSliderPercentage }) => {
      // Given: a recording three years after the others, and tracks 800 px wide behind headers 200 px wide
      const recording = sessionView.sources.find((source) => source.sourceKind === "audio")!;
      const laterRecording = {
        ...recording,
        id: "three-years-later",
        startPlainDateTimeMs: addDays(recording.startPlainDateTimeMs!, 3 * 365),
        endPlainDateTimeMs: addDays(recording.endPlainDateTimeMs!, 3 * 365),
      };
      await openApp(ROOM, PROJECT, {
        getSession: async () => ({ ...sessionView, sources: [...sessionView.sources, laterRecording] }),
      });
      const scroller = document.querySelector<HTMLElement>('main section[aria-label="Zeitachse"] > div')!;
      Object.defineProperty(scroller, "clientWidth", { configurable: true, value: 1000 });
      Object.defineProperty(scroller.querySelector("[data-track-header]"), "offsetWidth", {
        configurable: true,
        value: 200,
      });
      await fire(scroller, new Event("scroll"));

      // When
      await type(
        document.querySelector<HTMLInputElement>('main input[aria-label="Zeitachse vergrößern"]')!,
        zoomSliderPercentage,
      );

      // Then: some times are there, and with one line each at most four windows of 800 px at one per 48 px
      const timeCount = scroller.querySelectorAll("time").length;
      expect(timeCount).toBeGreaterThan(5);
      expect(timeCount).toBeLessThan(100);
      expect(document.querySelectorAll("main time").length).toBeLessThan(120);
    },
  );

  it("moves the visible part of a zoomed axis with the keys on the frame of the minimap, and says what it shows", async () => {
    // Given: tracks 800 px wide behind headers 200 px wide, zoomed in all the way
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const scroller = document.querySelector<HTMLElement>('main section[aria-label="Zeitachse"] > div')!;
    Object.defineProperty(scroller, "clientWidth", { configurable: true, value: 1000 });
    Object.defineProperty(scroller.querySelector("[data-track-header]"), "offsetWidth", {
      configurable: true,
      value: 200,
    });
    await fire(scroller, new Event("scroll"));
    await type(document.querySelector<HTMLInputElement>('main input[aria-label="Zeitachse vergrößern"]')!, "100");
    const frame = document.querySelector<HTMLElement>('main [role="scrollbar"]')!;
    const contentRange = getContentRange(sessionView)!;
    // At this zoom the room beyond the first and the last file is some ten seconds.
    const endRoomDurationMs = 10_000;

    // When
    await fire(frame, new KeyboardEvent("keydown", { key: "End", bubbles: true }));
    await fire(scroller, new Event("scroll"));

    // Then: the tracks show the last file and a little beyond, and the frame says so
    expect(scroller.scrollLeft).toBeGreaterThan(0);
    expect(frame.getAttribute("aria-valuenow")).toBe("100");
    expect(frame.getAttribute("aria-valuetext")).toMatch(
      new RegExp(`bis ${toHourMinutePlainTimeString(contentRange.endPlainDateTimeMs + endRoomDurationMs)}$`),
    );

    // When
    await fire(frame, new KeyboardEvent("keydown", { key: "Home", bubbles: true }));
    await fire(scroller, new Event("scroll"));

    // Then: back at the start
    expect(scroller.scrollLeft).toBe(0);
    expect(frame.getAttribute("aria-valuenow")).toBe("0");
    expect(frame.getAttribute("aria-valuetext")).toMatch(
      new RegExp(
        `^Sichtbar von ${toHourMinutePlainTimeString(contentRange.startPlainDateTimeMs - endRoomDurationMs)} bis`,
      ),
    );
  });

  it("plays from the menu also while the time field has the focus", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    await settleAfter(() => document.querySelector<HTMLInputElement>('main input[inputmode="numeric"]')!.focus());

    // When
    await settleAfter(() => void runCommand(TIMELINE_COMMANDS.togglePlayback));

    // Then
    expect(playback.get().playing).toBe(true);
  });

  it("plays with the space bar on an item of the tracks instead of pressing it", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    await settleAfter(() => getTimelineItemButton("v2").focus());

    // When
    await fire(
      getTimelineItemButton("v2"),
      new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }),
    );

    // Then
    expect(playback.get().playing).toBe(true);
    const keyUp = new KeyboardEvent("keyup", { key: " ", bubbles: true, cancelable: true });
    await fire(getTimelineItemButton("v2"), keyUp);
    expect(keyUp.defaultPrevented).toBe(true);
  });

  it("leaves the space bar to another button that has the focus, so it presses that button", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const clockIsRightButton = [...document.querySelectorAll<HTMLElement>("main tbody button")].find(
      (button) => button.textContent === "Uhr stimmt",
    )!;
    await settleAfter(() => clockIsRightButton.focus());

    // When
    await fire(clockIsRightButton, new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));

    // Then: nothing plays
    expect(playback.get().playing).toBe(false);

    // When: the same key with the focus nowhere in particular
    await settleAfter(() => clockIsRightButton.blur());
    await fire(document.body, new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));

    // Then
    expect(playback.get().playing).toBe(true);
  });

  it("opens a recording in the transcription on a double click", async () => {
    // Given
    const app = await openApp(ROOM, PROJECT, { getSession: async () => sessionView });

    // When
    await fire(getTimelineItemButton("v2"), new MouseEvent("dblclick", { bubbles: true }));

    // Then
    expect(app.history.location.pathname).toBe(`/session/${SESSION_ID}/transcription`);
    expect(app.history.location.search).toContain("source=v2");
  });

  it("says more about the item under the pointer on one card for all items", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const card = document.querySelector('main [role="tooltip"]')!;

    // When
    await fire(getTimelineItemButton("v3"), new MouseEvent("pointerover", { bubbles: true }));

    // Then
    expect(getTimelineItemButton("v3").getAttribute("aria-describedby")).toBe(card.id);
    expect(card.textContent).toContain("V-03");
    expect(card.textContent).toContain("Lage ist zu prüfen");
    expect(card.textContent).toContain("Doppelklick: mitschreiben");
  });

  it("says more about the item in keyboard focus on the same card", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const card = document.querySelector('main [role="tooltip"]')!;

    // When
    await fire(getTimelineItemButton("diary-entry-e2"), new FocusEvent("focusin", { bubbles: true }));

    // Then
    expect(getTimelineItemButton("diary-entry-e2").getAttribute("aria-describedby")).toBe(card.id);
    expect(card.textContent).toContain("Doppelklick: im Tagebuch öffnen");
  });

  it("draws the envelope of an analysed recording behind its label, and nothing for an empty one", async () => {
    // Given
    const envelopes = {
      v2: { rate: 4, loudnessValues: Uint8Array.from([10, 200, 40]) },
      v3: { rate: 4, loudnessValues: new Uint8Array() },
    };

    // When
    await openApp(ROOM, PROJECT, {
      getSession: async () => ({ ...sessionView, analyzedCount: 1 }),
      getEnvelopes: async () => envelopes,
    });

    // Then
    expect(getTimelineItemButton("v2").querySelector("canvas")?.width).toBe(3);
    expect(getTimelineItemButton("v1").querySelector("canvas")).toBeNull();
    expect(getTimelineItemButton("v3").querySelector("canvas")).toBeNull();
  });

  describe("episode track", () => {
    const firstEpisode = {
      index: 1,
      startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 2),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 58),
      sourceLabels: ["A-01"],
    };
    const loudPlainDateTimeMs = getSessionPlainDateTimeMs(11, 1);
    const viewWithEpisodes: SessionView = {
      ...sessionView,
      session: { ...sessionView.session, episodes: true },
      episodes: [firstEpisode],
      gaps: [
        {
          startPlainDateTimeMs: firstEpisode.endPlainDateTimeMs,
          endPlainDateTimeMs: getSessionPlainDateTimeMs(11, 5),
          sourceIds: [],
          diaryEntryIds: [],
          loudAtPlainDateTimeMs: [loudPlainDateTimeMs],
        },
      ],
      episodeEditCount: 2,
    };
    const getByLabel = (label: string) => document.querySelector<HTMLElement>(`main [aria-label="${label}"]`)!;

    it("is left out for a session without episodes, and “Episoden zeigen” switches them on", async () => {
      // Given
      const updateSession = vi.fn(async () => ({ sessionView: viewWithEpisodes, project: PROJECT }));
      await openApp(ROOM, PROJECT, { getSession: async () => sessionView, updateSession });
      expect(getByLabel("Episode 1, 10:02 bis 10:58")).toBeNull();

      // When
      await click(document.querySelector('main input[role="switch"]'));

      // Then
      expect(updateSession).toHaveBeenCalledWith(SESSION_ID, { episodes: true });
      expect(getByLabel("Episode 1, 10:02 bis 10:58").textContent).toBe("E1 · 10:02 – 10:58");
    });

    it("moves a boundary with the arrow keys on its grip", async () => {
      // Given
      const moveEpisodeEdge = vi.fn(async () => viewWithEpisodes);
      await openApp(ROOM, PROJECT, { getSession: async () => viewWithEpisodes, moveEpisodeEdge });
      const endGrip = getByLabel("Ende von Episode 1");
      expect(endGrip.getAttribute("aria-valuetext")).toBe("10:58:00");

      // When
      await fire(endGrip, new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));

      // Then
      const { endPlainDateTimeMs } = firstEpisode;
      expect(moveEpisodeEdge).toHaveBeenCalledWith(
        SESSION_ID,
        "end",
        endPlainDateTimeMs,
        endPlainDateTimeMs + EDGE_STEP_DURATION_MS,
      );
    });

    it("adds up quick presses on a grip before the main process has replied", async () => {
      // Given: the main process has not answered yet
      const moveEpisodeEdge = vi.fn(() => new Promise<SessionView>(() => {}));
      await openApp(ROOM, PROJECT, { getSession: async () => viewWithEpisodes, moveEpisodeEdge });
      const endGrip = getByLabel("Ende von Episode 1");

      // When
      for (let press = 0; press < 2; press++) {
        await fire(endGrip, new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
      }

      // Then: the second move goes on from where the first one left the grip
      const { endPlainDateTimeMs } = firstEpisode;
      expect(moveEpisodeEdge).toHaveBeenLastCalledWith(
        SESSION_ID,
        "end",
        endPlainDateTimeMs,
        endPlainDateTimeMs + 2 * EDGE_STEP_DURATION_MS,
      );
      expect(endGrip.getAttribute("aria-valuetext")).toBe("10:58:20");
    });

    it("ends a drag with Esc: the boundary stays, and the arrow keys move it again", async () => {
      // Given: a grip held down
      const moveEpisodeEdge = vi.fn(async () => viewWithEpisodes);
      await openApp(ROOM, PROJECT, { getSession: async () => viewWithEpisodes, moveEpisodeEdge });
      const endGrip = getByLabel("Ende von Episode 1");
      endGrip.setPointerCapture = vi.fn();
      await fire(endGrip, new PointerEvent("pointerdown", { button: 0, pointerId: 1, bubbles: true }));

      // When
      await fire(endGrip, new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await fire(endGrip, new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
      await fire(endGrip, new PointerEvent("pointerup", { button: 0, pointerId: 1, bubbles: true }));

      // Then: only the key moved the boundary, letting go did not
      const { endPlainDateTimeMs } = firstEpisode;
      expect(moveEpisodeEdge.mock.calls).toEqual([
        [SESSION_ID, "end", endPlainDateTimeMs, endPlainDateTimeMs + EDGE_STEP_DURATION_MS],
      ]);
    });

    it("makes a short episode around a loud spot on a click, without moving the playhead", async () => {
      // Given
      const addEpisodeAround = vi.fn(async () => viewWithEpisodes);
      await openApp(ROOM, PROJECT, { getSession: async () => viewWithEpisodes, addEpisodeAround });

      // When
      await click(getByLabel("Laute Stelle um 11:01:00 Uhr: Mini-Episode anlegen"));

      // Then
      expect(addEpisodeAround).toHaveBeenCalledWith(SESSION_ID, loudPlainDateTimeMs);
      expect(playback.get().positionPlainDateTimeMs).toBeNull();
    });

    it("takes back what was adjusted by hand from the row's menu", async () => {
      // Given
      const resetEpisodes = vi.fn(async () => viewWithEpisodes);
      await openApp(ROOM, PROJECT, { getSession: async () => viewWithEpisodes, resetEpisodes });
      const getMenuItem = (text: string) =>
        [...document.querySelectorAll<HTMLElement>('main [role="menuitem"]')].find((item) =>
          item.textContent.includes(text),
        )!;

      // When
      await click(getMenuItem("Anpassungen zurücksetzen"));

      // Then
      expect(resetEpisodes).toHaveBeenCalledWith(SESSION_ID);
      expect(getMenuItem("Anpassungen zurücksetzen").textContent).toContain("2 von Hand");
      expect((getMenuItem("Mini-Episode an der Abspielmarke") as HTMLButtonElement).disabled).toBe(true);
    });
  });

  it("explains the shapes of the axis in a legend, which the help menu opens too", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => sessionView });
    const legend = document.querySelector<HTMLElement>("main dialog")!;
    const showPopover = vi.spyOn(legend, "showPopover");

    // When
    await settleAfter(() => void runCommand(TIMELINE_COMMANDS.showLegend));

    // Then
    expect(showPopover).toHaveBeenCalled();
    expect([...legend.querySelectorAll("dt")].map((name) => name.textContent)).toEqual([
      "Aufnahme",
      "Vorschlag",
      "Foto",
      "Tagebucheintrag",
      "Episode",
      "Laute Stelle",
      "Anker",
      "Widerspruch",
      "Abspielmarke",
    ]);
    // And: each group of the list holds nothing but its term and its meaning
    expect(legend.querySelectorAll("dl > div > :not(dt, dd)")).toHaveLength(0);
  });

  it("says so when nothing has a position yet, and leads to “Material”", async () => {
    // Given
    const sources = sessionView.sources.map((source) => ({
      ...source,
      startPlainDateTimeMs: null,
      endPlainDateTimeMs: null,
    }));

    // When
    await openApp(ROOM, PROJECT, { getSession: async () => ({ ...sessionView, sources, diaryEntries: [] }) });

    // Then
    const main = document.querySelector("main")!;
    expect(main.textContent).toContain("Noch liegt nichts auf der Zeitachse.");
    expect(main.querySelector("a")!.getAttribute("href")).toContain("/material");
  });
});

/** The kinds of items on a track, each named once. */
function getItemKinds(timelineItems: readonly TimelineItem[]) {
  return [...new Set(timelineItems.map((item) => item.kind))];
}
function getTrackOfDevice(label: string) {
  return tracks.find((track) => track.device?.label === label)!;
}

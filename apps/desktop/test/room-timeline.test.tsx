// @vitest-environment happy-dom
/**
 * Room “Zeitachse” (`apps/desktop/src/renderer/rooms/timeline`): the arithmetic of the axis (range, zoom, ruler),
 * what lies on which track, where the arrow keys lead, and the room as the user meets it.
 */
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { getSessionPlainDateTimeMs } from "../src/renderer/gallery/material-fixture.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import {
  clampPxPerMinute,
  getAxisRange,
  getAxisWidthPx,
  getContentRange,
  getFitPxPerMinute,
  getOverviewTickStepDurationMs,
  getPlainDateTimeMsAtAxisFraction,
  getPxPerMinuteAtSliderFraction,
  getScrollLeftPx,
  getAxisFraction,
  getTickStepDurationMs,
  getTickPlainDateTimeMsList,
  getWheelZoomFactor,
  MAX_PX_PER_MINUTE,
  toHourMinutePlainTimeString,
  formatPercent,
  toSliderFraction,
} from "../src/renderer/rooms/timeline/axis.ts";
import { step, type TimelineState } from "../src/renderer/rooms/timeline/store.ts";
import {
  findItemIdForKey,
  getTracks,
  isItemMoveKey,
  type TimelineItem,
} from "../src/renderer/rooms/timeline/tracks.ts";
import { click, closeApps, fire, openApp, settleAfter } from "./shell-app.tsx";

const view = VIEW as SessionView;
const ROOM = `/session/${SESSION_ID}/timeline`;
const MINUTE_MS = 60_000;
const axisRange = getAxisRange(view)!;
const tracks = getTracks(view, axisRange);
/** The kinds of items on a track, each named once. */
const getItemKinds = (timelineItems: readonly TimelineItem[]) => [...new Set(timelineItems.map((item) => item.kind))];
const getTrackOfDevice = (label: string) => tracks.find((track) => track.device?.label === label)!;

describe("range of the axis", () => {
  it("spans everything with a position, with room on both sides, on round five minutes", () => {
    // When
    const contentRange = getContentRange(view)!;

    // Then
    expect(axisRange.startPlainDateTimeMs).toBeLessThan(contentRange.startPlainDateTimeMs);
    expect(axisRange.endPlainDateTimeMs).toBeGreaterThan(contentRange.endPlainDateTimeMs);
    expect(axisRange.startPlainDateTimeMs % (5 * MINUTE_MS)).toBe(0);
    expect(axisRange.endPlainDateTimeMs % (5 * MINUTE_MS)).toBe(0);
  });

  it("is missing while nothing has a position", () => {
    // Given
    const rows = view.rows.map((row) => ({ ...row, startPlainDateTimeMs: null, endPlainDateTimeMs: null }));

    // Then
    expect(getAxisRange({ rows, diary: [] })).toBeNull();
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
    expect(formatPercent(0.123456789)).toBe("12.3457%");
    expect(toHourMinutePlainTimeString(momentPlainDateTimeMs)).toBe("11:00");
  });
});

describe("zoom of the axis", () => {
  const hourRange = { startPlainDateTimeMs: 0, endPlainDateTimeMs: 60 * MINUTE_MS };

  it("fits the whole axis into the visible width and never zooms further out", () => {
    // When
    const fitPxPerMinute = getFitPxPerMinute(hourRange, 600);

    // Then
    expect(fitPxPerMinute).toBe(10);
    expect(clampPxPerMinute(2, fitPxPerMinute)).toBe(fitPxPerMinute);
    expect(clampPxPerMinute(100_000, fitPxPerMinute)).toBe(MAX_PX_PER_MINUTE);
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
    const tenHourRange = { startPlainDateTimeMs: 0, endPlainDateTimeMs: 10 * 60 * MINUTE_MS };

    // Then
    expect(getOverviewTickStepDurationMs(hourRange)).toBe(15 * MINUTE_MS);
    expect(getOverviewTickStepDurationMs(tenHourRange)).toBe(120 * MINUTE_MS);
  });

  it("maps the slider to the zoom and back, from “everything fits” to closest", () => {
    // Given
    const fitPxPerMinute = 10;

    // Then
    expect(getPxPerMinuteAtSliderFraction(0, fitPxPerMinute)).toBeCloseTo(fitPxPerMinute);
    expect(getPxPerMinuteAtSliderFraction(1, fitPxPerMinute)).toBeCloseTo(MAX_PX_PER_MINUTE);
    expect(toSliderFraction(getPxPerMinuteAtSliderFraction(0.4, fitPxPerMinute), fitPxPerMinute)).toBeCloseTo(0.4);
  });

  it("scrolls so that a fraction of the axis stays under the pointer", () => {
    // Then
    expect(getScrollLeftPx(0.5, 200, 2000)).toBe(800);
    expect(getScrollLeftPx(0.01, 200, 2000)).toBe(0);
  });

  it("names fewer times on the ruler the further one zooms out", () => {
    // When
    const closeStepDurationMs = getTickStepDurationMs(120);
    const farStepDurationMs = getTickStepDurationMs(1);

    // Then
    expect(closeStepDurationMs).toBeLessThan(farStepDurationMs);
    expect(getTickPlainDateTimeMsList(hourRange, 15 * MINUTE_MS)).toEqual(
      [0, 15, 30, 45].map((minutes) => minutes * MINUTE_MS),
    );
  });
});

describe("tracks of the axis", () => {
  it("puts the reference clock first and gives every device its track", () => {
    // Then
    expect(tracks[0]!.device?.isReference).toBe(true);
    expect(tracks[0]!.deviceClockState?.kind).toBe("reference");
    expect(tracks.map((track) => track.device?.label).toSorted()).toEqual(
      view.allDevices.map((device) => device.label).toSorted(),
    );
  });

  it("draws recordings as bars, photos as moments and the diary by its entries, in the order of time", () => {
    // When
    const tripod = getTrackOfDevice("Kamera Stativ");
    const camera = getTrackOfDevice("Fotos Gehege");
    const diary = getTrackOfDevice("Tagebuch");

    // Then
    expect(getItemKinds(tripod.timelineItems)).toEqual(["recording"]);
    expect(getItemKinds(camera.timelineItems)).toEqual(["moment"]);
    expect(diary.timelineItems.map((item) => item.id)).toEqual(["entry-e2"]);
    for (const track of tracks) {
      const startAxisFractions = track.timelineItems.map((item) => item.startAxisFraction);
      expect(startAxisFractions).toEqual(startAxisFractions.toSorted((a, b) => a - b));
    }
  });

  it("leaves files without a time off the axis but keeps them with the track of their device", () => {
    // Given
    const untimedRow = view.rows.find((row) => row.startPlainDateTimeMs === null && row.kind !== "diary")!;
    const track = tracks.find((candidate) => candidate.sources.includes(untimedRow))!;

    // Then
    expect(track.timelineItems.some((item) => item.id === untimedRow.id)).toBe(false);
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

describe("what the room remembers", () => {
  it("keeps where the axis stood when the room is left", () => {
    // Given
    const state: TimelineState = { rememberedViewport: null };
    const rememberedViewport = { pxPerMinute: 12, startPlainDateTimeMs: getSessionPlainDateTimeMs(11, 0) };

    // When
    step(state, { type: "rememberViewport", rememberedViewport });

    // Then
    expect(state.rememberedViewport).toEqual(rememberedViewport);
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
    await openApp(ROOM, PROJECT, { getSession: async () => view });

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
    const app = await openApp(ROOM, PROJECT, { getSession: async () => view });

    // When
    await click(getTimelineItemButton("v2"));

    // Then
    expect(app.history.location.search).toContain("source=v2");
    expect(getTimelineItemButton("v2").getAttribute("aria-current")).toBe("true");
    expect(document.querySelectorAll('main [data-item-id][tabindex="0"]')).toHaveLength(1);
  });

  it("moves the focus along the track with the arrow keys", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => view });
    await settleAfter(() => getTimelineItemButton("v1").focus());

    // When
    await fire(getTimelineItemButton("v1"), new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));

    // Then
    expect(document.activeElement).not.toBe(getTimelineItemButton("v1"));
    expect(document.activeElement?.closest("li")).toBe(getTimelineItemButton("v1").closest("li"));
  });

  it("says so when nothing has a position yet, and leads to “Material”", async () => {
    // Given
    const rows = view.rows.map((row) => ({ ...row, startPlainDateTimeMs: null, endPlainDateTimeMs: null }));

    // When
    await openApp(ROOM, PROJECT, { getSession: async () => ({ ...view, rows, diary: [] }) });

    // Then
    const main = document.querySelector("main")!;
    expect(main.textContent).toContain("Noch liegt nichts auf der Zeitachse.");
    expect(main.querySelector("a")!.getAttribute("href")).toContain("/material");
  });
});

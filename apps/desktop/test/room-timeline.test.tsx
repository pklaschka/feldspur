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
  getContentSpan,
  getFitPxPerMinute,
  getOverviewTickStepMs,
  getPlainDateTimeMsAtShare,
  getPxPerMinuteAtSliderShare,
  getScrollLeftPx,
  getShare,
  getTickStepMs,
  getTicks,
  getWheelZoomFactor,
  MAX_PX_PER_MINUTE,
  toPercent,
  toSliderShare,
} from "../src/renderer/rooms/timeline/axis.ts";
import { step, type TimelineState } from "../src/renderer/rooms/timeline/store.ts";
import { findKeyTarget, getTracks, type LaneItem } from "../src/renderer/rooms/timeline/tracks.ts";
import { click, closeApps, fire, openApp, settleAfter } from "./shell-app.tsx";

const view = VIEW as SessionView;
const ROOM = `/session/${SESSION_ID}/timeline`;
const MINUTE_MS = 60_000;
const range = getAxisRange(view)!;
const tracks = getTracks(view, range);
/** The kinds of items on a track, each named once. */
const getKinds = (items: readonly LaneItem[]) => [...new Set(items.map((item) => item.kind))];
const getTrack = (label: string) => tracks.find((track) => track.device?.label === label)!;

describe("range of the axis", () => {
  it("spans everything with a position, with room on both sides, on round five minutes", () => {
    // When
    const span = getContentSpan(view)!;

    // Then
    expect(range.startPlainDateTimeMs).toBeLessThan(span.startPlainDateTimeMs);
    expect(range.endPlainDateTimeMs).toBeGreaterThan(span.endPlainDateTimeMs);
    expect(range.startPlainDateTimeMs % (5 * MINUTE_MS)).toBe(0);
    expect(range.endPlainDateTimeMs % (5 * MINUTE_MS)).toBe(0);
  });

  it("is missing while nothing has a position", () => {
    // Given
    const rows = view.rows.map((row) => ({ ...row, startPlainDateTimeMs: null, endPlainDateTimeMs: null }));

    // Then
    expect(getAxisRange({ rows, diary: [] })).toBeNull();
  });

  it("turns a moment into a share of the axis and back", () => {
    // Given
    const moment = getSessionPlainDateTimeMs(11, 0);

    // When
    const share = getShare(range, moment);

    // Then
    expect(share).toBeGreaterThan(0);
    expect(share).toBeLessThan(1);
    expect(getPlainDateTimeMsAtShare(range, share)).toBeCloseTo(moment, 3);
    expect(toPercent(0.123456789)).toBe("12.3457%");
  });
});

describe("zoom of the axis", () => {
  const hour = { startPlainDateTimeMs: 0, endPlainDateTimeMs: 60 * MINUTE_MS };

  it("fits the whole axis into the visible width and never zooms further out", () => {
    // When
    const fit = getFitPxPerMinute(hour, 600);

    // Then
    expect(fit).toBe(10);
    expect(clampPxPerMinute(2, fit)).toBe(fit);
    expect(clampPxPerMinute(100_000, fit)).toBe(MAX_PX_PER_MINUTE);
  });

  it("makes the axis as wide as its minutes take at the zoom", () => {
    // Then
    expect(getAxisWidthPx(hour, 10)).toBe(600);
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

  it("names only a handful of times on the day strip, however long the session is", () => {
    // Given
    const day = { startPlainDateTimeMs: 0, endPlainDateTimeMs: 10 * 60 * MINUTE_MS };

    // Then
    expect(getOverviewTickStepMs(hour)).toBe(15 * MINUTE_MS);
    expect(getOverviewTickStepMs(day)).toBe(120 * MINUTE_MS);
  });

  it("maps the slider to the zoom and back, from “everything fits” to closest", () => {
    // Given
    const fit = 10;

    // Then
    expect(getPxPerMinuteAtSliderShare(0, fit)).toBeCloseTo(fit);
    expect(getPxPerMinuteAtSliderShare(1, fit)).toBeCloseTo(MAX_PX_PER_MINUTE);
    expect(toSliderShare(getPxPerMinuteAtSliderShare(0.4, fit), fit)).toBeCloseTo(0.4);
  });

  it("scrolls so that a share of the axis stays under the pointer", () => {
    // Then
    expect(getScrollLeftPx(0.5, 200, 2000)).toBe(800);
    expect(getScrollLeftPx(0.01, 200, 2000)).toBe(0);
  });

  it("names fewer times on the ruler the further one zooms out", () => {
    // When
    const closeStepMs = getTickStepMs(120);
    const farStepMs = getTickStepMs(1);

    // Then
    expect(closeStepMs).toBeLessThan(farStepMs);
    expect(getTicks(hour, 15 * MINUTE_MS)).toEqual([0, 15, 30, 45].map((minutes) => minutes * MINUTE_MS));
  });
});

describe("tracks of the axis", () => {
  it("puts the reference clock first and gives every device its track", () => {
    // Then
    expect(tracks[0]!.device?.isReference).toBe(true);
    expect(tracks.map((track) => track.device?.label).toSorted()).toEqual(
      view.allDevices.map((device) => device.label).toSorted(),
    );
  });

  it("draws recordings as bars, photos as moments and the diary by its entries, in the order of time", () => {
    // When
    const tripod = getTrack("Kamera Stativ");
    const camera = getTrack("Fotos Gehege");
    const diary = getTrack("Tagebuch");

    // Then
    expect(getKinds(tripod.items)).toEqual(["recording"]);
    expect(getKinds(camera.items)).toEqual(["moment"]);
    expect(diary.items.map((item) => item.id)).toEqual(["entry-e2"]);
    for (const track of tracks) {
      const starts = track.items.map((item) => item.startShare);
      expect(starts).toEqual(starts.toSorted((a, b) => a - b));
    }
  });

  it("leaves files without a time off the axis but counts them for the head", () => {
    // Given
    const untimed = view.rows.find((row) => row.startPlainDateTimeMs === null && row.kind !== "diary")!;
    const track = tracks.find((candidate) => candidate.rows.includes(untimed))!;

    // Then
    expect(track.items.some((item) => item.id === untimed.id)).toBe(false);
  });
});

describe("arrow keys on the axis", () => {
  const tripod = getTrack("Kamera Stativ");
  const [first, second] = tripod.items;

  it("walk along the track and stop at its ends", () => {
    // Then
    expect(findKeyTarget(tracks, first!.id, "ArrowRight")).toBe(second!.id);
    expect(findKeyTarget(tracks, second!.id, "ArrowLeft")).toBe(first!.id);
    expect(findKeyTarget(tracks, first!.id, "ArrowLeft")).toBeNull();
    expect(findKeyTarget(tracks, first!.id, "End")).toBe(tripod.items.at(-1)!.id);
    expect(findKeyTarget(tracks, tripod.items.at(-1)!.id, "Home")).toBe(first!.id);
  });

  it("change to the item nearest in time on the next track that holds anything", () => {
    // When
    const below = findKeyTarget(tracks, first!.id, "ArrowDown")!;

    // Then
    const trackIndex = tracks.findIndex((track) => track.items.some((item) => item.id === below));
    expect(trackIndex).toBeGreaterThan(tracks.indexOf(tripod));
    expect(findKeyTarget(tracks, tracks[0]!.items[0]!.id, "ArrowUp")).toBeNull();
    expect(findKeyTarget(tracks, first!.id, "a")).toBeNull();
  });
});

describe("what the room remembers", () => {
  it("keeps where the axis stood when the room is left", () => {
    // Given
    const state: TimelineState = { rememberedAxisView: null };
    const remembered = { pxPerMinute: 12, startShare: 0.25 };

    // When
    step(state, { type: "rememberAxisView", remembered });

    // Then
    expect(state.rememberedAxisView).toEqual(remembered);
  });
});

describe("room “Zeitachse”", () => {
  beforeEach(() => setLocale("de"));
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });
  const getItem = (id: string) => document.querySelector<HTMLElement>(`[data-item-id="${id}"]`)!;

  it("shows a track per device under “Gerät und Uhr” and says how each clock stands", async () => {
    // When
    await openApp(ROOM, PROJECT, { getSession: async () => view });

    // Then
    const heads = [...document.querySelectorAll("main li h3")].map((head) => head.textContent);
    expect(heads).toEqual(tracks.map((track) => track.device!.label));
    expect(document.querySelector("main")!.textContent).toContain("Gerät und Uhr");
    expect(document.querySelector("main li")!.textContent).toContain("Referenzuhr");
    expect(getItem("v1").getAttribute("aria-label")).toContain("V-01, C0001.MP4");
  });

  it("selects the clicked item, carries it in the address, and lets Tab reach only one item", async () => {
    // Given
    const app = await openApp(ROOM, PROJECT, { getSession: async () => view });

    // When
    await click(getItem("v2"));

    // Then
    expect(app.history.location.search).toContain("source=v2");
    expect(getItem("v2").getAttribute("aria-current")).toBe("true");
    expect(document.querySelectorAll('main [data-item-id][tabindex="0"]')).toHaveLength(1);
  });

  it("moves the focus along the track with the arrow keys", async () => {
    // Given
    await openApp(ROOM, PROJECT, { getSession: async () => view });
    await settleAfter(() => getItem("v1").focus());

    // When
    await fire(getItem("v1"), new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));

    // Then
    expect(document.activeElement).not.toBe(getItem("v1"));
    expect(document.activeElement?.closest("li")).toBe(getItem("v1").closest("li"));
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

// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, both ends of the axis (`rooms/timeline/axis/timelineViewport.ts`): zoomed in, one can scroll only a
 * little past the first and the last file, on every way that leads there, and as far as a typed time puts the playhead.
 */
import { addDays, toMilliseconds, toPlainDateTimeMs } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { TimelineViewport } from "../../../../src/renderer/rooms/timeline/axis/timelineViewport.ts";
import { getOccupiedRange } from "../../../../src/renderer/rooms/timeline/axis/tracks/useOccupiedRange.ts";
import {
  getAxisFraction,
  getAxisRangeAround,
  getPlainDateTimeMsAtAxisFraction,
} from "../../../../src/renderer/session/axisRange.ts";

const VISIBLE_WIDTH_PX = 1000;
/** The closest zoom shows 1000 px at 240 px per minute. */
const VISIBLE_DURATION_MS = toMilliseconds({ seconds: 250 });
/** At most this share of the visible width is empty beyond the first or the last file. */
const LARGEST_ROOM_DURATION_MS = VISIBLE_DURATION_MS * 0.081;

/** Two years of files; the axis reaches a week past both ends. */
const CONTENT_RANGE = {
  startPlainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2024-03-05T10:00")),
  endPlainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-03-05T10:00")),
};
const AXIS_RANGE = getAxisRangeAround(CONTENT_RANGE);
const DAY_AFTER_CONTENT = addDays(CONTENT_RANGE.endPlainDateTimeMs, 1);

describe("the ends of a long axis at the closest zoom", () => {
  let scroller: HTMLElement;
  let viewport: TimelineViewport;
  let detach: () => void;
  beforeEach(() => {
    // Given
    scroller = document.body.appendChild(document.createElement("div"));
    Object.defineProperty(scroller, "clientWidth", { value: VISIBLE_WIDTH_PX });
    viewport = new TimelineViewport(AXIS_RANGE, CONTENT_RANGE);
    detach = viewport.attach(scroller);
    viewport.zoomToSliderFraction(1);
  });
  afterEach(() => {
    detach();
    scroller.remove();
  });

  const getVisibleRange = () => {
    const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getViewState();
    return {
      startPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(AXIS_RANGE, viewportStartAxisFraction),
      endPlainDateTimeMs: getPlainDateTimeMsAtAxisFraction(
        AXIS_RANGE,
        viewportStartAxisFraction + viewportLengthAxisFraction,
      ),
    };
  };
  const expectLastFileAtTheEnd = () => {
    const roomDurationMs = getVisibleRange().endPlainDateTimeMs - CONTENT_RANGE.endPlainDateTimeMs;
    expect(roomDurationMs).toBeGreaterThan(0);
    expect(roomDurationMs).toBeLessThanOrEqual(LARGEST_ROOM_DURATION_MS);
  };
  const scrollInTheBrowserTo = (scrollLeftPx: number) => {
    scroller.scrollLeft = scrollLeftPx;
    scroller.dispatchEvent(new Event("scroll"));
  };

  it("the frame on the minimap stops a little before the first and after the last file", () => {
    // When
    viewport.scrollToAxisFraction(0);
    // Then
    const roomDurationMs = CONTENT_RANGE.startPlainDateTimeMs - getVisibleRange().startPlainDateTimeMs;
    expect(roomDurationMs).toBeGreaterThan(0);
    expect(roomDurationMs).toBeLessThanOrEqual(LARGEST_ROOM_DURATION_MS);
    expect(viewport.getViewState().scrolledFraction).toBe(0);

    // When
    viewport.scrollToAxisFraction(1);
    // Then
    expectLastFileAtTheEnd();
    expect(viewport.getViewState().scrolledFraction).toBeCloseTo(1);
  });

  it("the track lanes end there, so the browser scrolls no further either", () => {
    // Given
    viewport.scrollToAxisFraction(1);
    const laidOutWidthPx = Number.parseFloat(scroller.style.getPropertyValue("--laid-out-width"));

    // When: as far as the browser goes
    scrollInTheBrowserTo(laidOutWidthPx - VISIBLE_WIDTH_PX);

    // Then
    expectLastFileAtTheEnd();
  });

  it("zooming in around a pointer in the empty end leads back to the last file", () => {
    // Given: the whole axis, the pointer at its right edge, a week after the last file
    viewport.zoomToSliderFraction(0);

    // When
    for (let notchIndex = 0; notchIndex < 200; notchIndex++)
      // happy-dom gives a wheel event no place of its own.
      scroller.dispatchEvent(
        Object.assign(new WheelEvent("wheel", { deltaY: -100 }), { clientX: VISIBLE_WIDTH_PX - 1 }),
      );

    // Then
    expect(viewport.getViewState().sliderFraction).toBeCloseTo(1);
    expectLastFileAtTheEnd();
  });

  it("a time typed past the last file is brought into view and stays in reach until the playhead is back", () => {
    // When
    viewport.followPlayhead(DAY_AFTER_CONTENT);
    viewport.zoomToSliderFraction(0.99);
    // Then
    expect(getVisibleRange().startPlainDateTimeMs).toBeLessThan(DAY_AFTER_CONTENT);
    expect(getVisibleRange().endPlainDateTimeMs).toBeGreaterThan(DAY_AFTER_CONTENT);

    // When: the playhead goes back, and the zoom changes
    viewport.followPlayhead(CONTENT_RANGE.endPlainDateTimeMs);
    viewport.zoomToSliderFraction(1);
    viewport.scrollToAxisFraction(1);
    // Then
    expectLastFileAtTheEnd();
  });

  it("a playhead put into the empty end by a click while zoomed out does not open it for scrolling", () => {
    // Given
    viewport.zoomToSliderFraction(0);
    viewport.followPlayhead(DAY_AFTER_CONTENT);

    // When
    viewport.zoomToSliderFraction(1);
    viewport.scrollToAxisFraction(1);

    // Then
    expectLastFileAtTheEnd();
  });

  it("a view remembered from far past the last file opens at the last file", () => {
    // Given
    const rememberedViewport = { pxPerMinute: 240, startPlainDateTimeMs: DAY_AFTER_CONTENT };
    detach();

    // When
    viewport = new TimelineViewport(AXIS_RANGE, CONTENT_RANGE, rememberedViewport);
    detach = viewport.attach(scroller);

    // Then
    expectLastFileAtTheEnd();
  });
});

describe("an axis with little on it, zoomed until everything is in sight at once", () => {
  it("keeps it in the middle at every step, wherever the pointer is", () => {
    // Given: two minutes of files on an axis that reaches five minutes past both ends
    const contentRange = {
      startPlainDateTimeMs: CONTENT_RANGE.startPlainDateTimeMs,
      endPlainDateTimeMs: CONTENT_RANGE.startPlainDateTimeMs + toMilliseconds({ minutes: 2 }),
    };
    const axisRange = getAxisRangeAround(contentRange);
    const contentMiddleAxisFraction =
      (getAxisFraction(axisRange, contentRange.startPlainDateTimeMs) +
        getAxisFraction(axisRange, contentRange.endPlainDateTimeMs)) /
      2;
    const scroller = document.body.appendChild(document.createElement("div"));
    Object.defineProperty(scroller, "clientWidth", { value: VISIBLE_WIDTH_PX });
    const viewport = new TimelineViewport(axisRange, contentRange);
    const detach = viewport.attach(scroller);
    viewport.zoomToSliderFraction(0.5);

    // When: zoomed in and out in small steps, the pointer near the right edge
    for (const deltaY of [...Array.from({ length: 20 }, () => -10), ...Array.from({ length: 20 }, () => 10)]) {
      scroller.dispatchEvent(Object.assign(new WheelEvent("wheel", { deltaY }), { clientX: VISIBLE_WIDTH_PX - 1 }));

      // Then
      const { viewportStartAxisFraction, viewportLengthAxisFraction } = viewport.getViewState();
      const middlePx =
        ((contentMiddleAxisFraction - viewportStartAxisFraction) / viewportLengthAxisFraction) * VISIBLE_WIDTH_PX;
      expect(middlePx).toBeCloseTo(VISIBLE_WIDTH_PX / 2, 5);
    }
    detach();
    scroller.remove();
  });
});

describe("what counts as the first and the last thing on the axis", () => {
  const sessionView = {
    session: {},
    sources: [CONTENT_RANGE],
    diaryEntries: [],
    episodes: null,
  } as unknown as Parameters<typeof getOccupiedRange>[0];

  it("is the content; an episode moved past it and the outline of a file that would move count, too", () => {
    // Given
    const episode = { ...CONTENT_RANGE, endPlainDateTimeMs: DAY_AFTER_CONTENT, index: 1, sourceLabels: [] };
    const twoDaysBefore = addDays(CONTENT_RANGE.startPlainDateTimeMs, -2);
    const ghost = {
      itemId: "photo",
      startAxisFraction: getAxisFraction(AXIS_RANGE, twoDaysBefore),
      lengthAxisFraction: null,
    };

    // Then
    expect(getOccupiedRange(sessionView, AXIS_RANGE, [])).toEqual(CONTENT_RANGE);
    const occupiedRange = getOccupiedRange({ ...sessionView, episodes: [episode] }, AXIS_RANGE, [ghost]);
    expect(occupiedRange.startPlainDateTimeMs).toBeCloseTo(twoDaysBefore, 0);
    expect(occupiedRange.endPlainDateTimeMs).toBe(DAY_AFTER_CONTENT);
  });

  it("never reaches past the axis", () => {
    // Given: an outline a whole axis to the right
    const ghost = { itemId: "photo", startAxisFraction: 2, lengthAxisFraction: null };

    // Then
    expect(getOccupiedRange(sessionView, AXIS_RANGE, [ghost]).endPlainDateTimeMs).toBe(AXIS_RANGE.endPlainDateTimeMs);
  });
});

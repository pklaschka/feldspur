/**
 * Room “Zeitachse”: what the ruler names on an axis of any length (`rooms/timeline/model/axis/ruler.ts`), and how an axis wider
 * than the browser can lay out is laid out in part (`rooms/timeline/model/axis/axis.ts`).
 */
import { addDays, toPlainDateTimeMs } from "@feldspur/core/time";
import { describe, expect, it } from "vite-plus/test";
import {
  getAxisFractionAtScrollLeft,
  getAxisWidthPx,
  getFitPxPerMinute,
  getLaidOutPart,
  getPxPerMinuteAtSliderFraction,
  getScrollablePart,
  getScrollLeftPx,
  getViewportStartAxisFraction,
  getZoomRange,
  MAX_LAID_OUT_WIDTH_PX,
  MAX_PX_PER_MINUTE,
  WHOLE_AXIS_PART,
} from "../../../../src/renderer/rooms/timeline/model/axis/axis.ts";
import {
  formatRulerTick,
  getRulerTicks,
  getTickStep,
} from "../../../../src/renderer/rooms/timeline/model/axis/ruler.ts";
import {
  type AxisRange,
  getAxisDurationMs,
  getAxisFraction,
  getAxisRange,
  getAxisRangeAround,
} from "../../../../src/renderer/model/axisRange.ts";

const VISIBLE_WIDTH_PX = 1000;

/** Axes from an hour to ten years, all from the same moment on. */
const AXIS_RANGES = {
  "1 hour": createAxisRange("2024-03-05T10:00", { hours: 1 }),
  "1 day": createAxisRange("2024-03-05T10:00", { days: 1 }),
  "1 week": createAxisRange("2024-03-05T10:00", { weeks: 1 }),
  "3 months": createAxisRange("2024-03-05T10:00", { months: 3 }),
  "2.5 years": createAxisRange("2024-03-05T10:00", { years: 2, months: 6 }),
  "10 years": createAxisRange("2024-03-05T10:00", { years: 10 }),
};

describe("the ruler with the whole axis in sight", () => {
  it.each`
    axisLength     | firstLabels
    ${"1 hour"}    | ${["10:00", "10:05", "10:10"]}
    ${"1 day"}     | ${["10:00", "12:00", "14:00", "16:00", "18:00", "20:00", "22:00", "06.03."]}
    ${"1 week"}    | ${["12:00", "06.03.", "12:00", "07.03."]}
    ${"3 months"}  | ${["11.03.", "18.03.", "25.03.", "01.04."]}
    ${"2.5 years"} | ${["Apr.", "Juli", "Okt.", "Jan. 2025", "Apr."]}
    ${"10 years"}  | ${["2025", "2026", "2027"]}
  `("over $axisLength names $firstLabels", ({ axisLength, firstLabels }) => {
    // Given
    const axisRange = AXIS_RANGES[axisLength as keyof typeof AXIS_RANGES];

    // When
    const tickStep = getTickStep(getFitPxPerMinute(axisRange, VISIBLE_WIDTH_PX));
    const labels = getRulerTicks(axisRange, tickStep).map((tick) => formatRulerTick(tick, tickStep, axisRange, "de"));

    // Then: with enough of them to find one's way, and none so close that the texts touch
    expect(labels.slice(0, firstLabels.length)).toEqual(firstLabels);
    expect(labels.length).toBeGreaterThanOrEqual(6);
    expect(labels.length).toBeLessThanOrEqual(VISIBLE_WIDTH_PX / 64 + 1);
  });

  it("writes the year with the first day of it, and the months as a word in English", () => {
    // Given
    const axisRange = createAxisRange("2024-12-20T00:00", { months: 1 });
    const dayStep = getTickStep(getFitPxPerMinute(axisRange, 3 * VISIBLE_WIDTH_PX));
    const monthStep = getTickStep(getFitPxPerMinute(AXIS_RANGES["2.5 years"], 3 * VISIBLE_WIDTH_PX));
    const newYear = toPlainDateTimeMs(Temporal.PlainDateTime.from("2025-01-01"));

    // Then
    expect(formatRulerTick(newYear, dayStep, axisRange, "de")).toBe("01.01.2025");
    expect(formatRulerTick(addDays(newYear, 1), dayStep, axisRange, "de")).toBe("02.01.");
    expect(formatRulerTick(newYear, monthStep, axisRange, "en")).toBe("Jan 2025");
    expect(formatRulerTick(addDays(newYear, 31), monthStep, axisRange, "en")).toBe("Feb");
  });

  it("names no day while nobody knows the session's date", () => {
    // Given
    const axisRange = { ...AXIS_RANGES["1 day"], isDateUnknown: true };
    const midnight = toPlainDateTimeMs(Temporal.PlainDateTime.from("2024-03-06"));

    // Then
    expect(formatRulerTick(midnight, getTickStep(1), axisRange, "de")).toBe("00:00");
  });
});

describe("zoom of an axis of any length", () => {
  it.each(Object.entries(AXIS_RANGES))("goes from the whole axis in sight to half minutes over %s", (_, axisRange) => {
    // Given
    const zoomRange = getZoomRange(axisRange, VISIBLE_WIDTH_PX);

    // Then
    expect(getAxisWidthPx(axisRange, getPxPerMinuteAtSliderFraction(0, zoomRange))).toBeCloseTo(VISIBLE_WIDTH_PX);
    expect(getPxPerMinuteAtSliderFraction(1, zoomRange)).toBeCloseTo(MAX_PX_PER_MINUTE);
    const [firstTick, secondTick] = getRulerTicks(axisRange, getTickStep(MAX_PX_PER_MINUTE));
    expect(secondTick! - firstTick!).toBe(30_000);
  });

  it("keeps the moment under the pointer, and stops at both ends of what one can scroll to", () => {
    // Then
    expect(getViewportStartAxisFraction(0.5, 200, 2000, 1000, WHOLE_AXIS_PART)).toBe(0.4);
    expect(getViewportStartAxisFraction(0.01, 200, 2000, 1000, WHOLE_AXIS_PART)).toBe(0);
    expect(getViewportStartAxisFraction(1, 200, 2000, 1000, WHOLE_AXIS_PART)).toBe(0.5);
    const scrollablePart = { startAxisFraction: 0.125, lengthAxisFraction: 0.75 };
    expect(getViewportStartAxisFraction(0.01, 200, 2000, 1000, scrollablePart)).toBe(0.125);
    expect(getViewportStartAxisFraction(1, 200, 2000, 1000, scrollablePart)).toBe(0.375);
  });
});

describe("the part of the axis that is laid out", () => {
  it.each(Object.entries(AXIS_RANGES))(
    "is never wider than the browser can lay out and always holds what is in sight, over %s",
    (_, axisRange) => {
      for (const sliderFraction of [0, 0.25, 0.5, 0.75, 1]) {
        const pxPerMinute = getPxPerMinuteAtSliderFraction(sliderFraction, getZoomRange(axisRange, VISIBLE_WIDTH_PX));
        const axisWidthPx = getAxisWidthPx(axisRange, pxPerMinute);
        const lengthAxisFraction = VISIBLE_WIDTH_PX / axisWidthPx;
        for (const place of [0, 0.5, 1]) {
          // When
          const startAxisFraction = place * (1 - lengthAxisFraction);
          const laidOutPart = getLaidOutPart(
            WHOLE_AXIS_PART,
            { startAxisFraction, lengthAxisFraction },
            axisWidthPx,
            WHOLE_AXIS_PART,
          );

          // Then
          const laidOutWidthPx = laidOutPart.lengthAxisFraction * axisWidthPx;
          const scrollLeftPx = getScrollLeftPx(startAxisFraction, laidOutPart, axisWidthPx);
          expect(laidOutWidthPx).toBeLessThanOrEqual(MAX_LAID_OUT_WIDTH_PX);
          expect(scrollLeftPx).toBeGreaterThanOrEqual(0);
          expect(scrollLeftPx).toBeLessThanOrEqual(laidOutWidthPx - VISIBLE_WIDTH_PX + 0.01);
          expect(getAxisFractionAtScrollLeft(scrollLeftPx, laidOutPart, axisWidthPx)).toBeCloseTo(startAxisFraction);
        }
      }
    },
  );

  it("is the whole axis for a session of one day at every zoom", () => {
    // Given
    const axisWidthPx = getAxisWidthPx(AXIS_RANGES["1 day"], MAX_PX_PER_MINUTE);

    // Then
    expect(
      getLaidOutPart(
        WHOLE_AXIS_PART,
        { startAxisFraction: 0.3, lengthAxisFraction: 0.01 },
        axisWidthPx,
        WHOLE_AXIS_PART,
      ),
    ).toBe(WHOLE_AXIS_PART);
  });

  it("stays while scrolling within it, and another follows before its end comes into sight", () => {
    // Given: ten million pixels, laid out around the middle
    const axisWidthPx = 10_000_000;
    const getPartInSightAt = (startAxisFraction: number) => ({ startAxisFraction, lengthAxisFraction: 0.0001 });
    const laidOutPart = getLaidOutPart(WHOLE_AXIS_PART, getPartInSightAt(0.5), axisWidthPx, WHOLE_AXIS_PART);

    // Then
    expect(getLaidOutPart(laidOutPart, getPartInSightAt(0.54), axisWidthPx, WHOLE_AXIS_PART)).toBe(laidOutPart);
    const nextPart = getLaidOutPart(laidOutPart, getPartInSightAt(0.549), axisWidthPx, WHOLE_AXIS_PART);
    expect(nextPart.startAxisFraction).toBeGreaterThan(laidOutPart.startAxisFraction);
    expect(nextPart.startAxisFraction).toBeLessThan(0.549);
  });
});

describe("how far one can scroll past the first and the last thing on the axis", () => {
  it.each(Object.entries(AXIS_RANGES))(
    "is the whole axis zoomed out, and else a small part of what is in sight, over %s",
    (_, contentRange) => {
      // Given
      const axisRange = getAxisRangeAround(contentRange);
      const occupiedPart = getPartOf(axisRange, contentRange);
      const zoomRange = getZoomRange(axisRange, VISIBLE_WIDTH_PX);
      let scrollablePart = WHOLE_AXIS_PART;
      // Zooming in step by step and out again, as the wheel does
      const zoomInSteps = Array.from({ length: 101 }, (_unused, stepIndex) => stepIndex / 100);
      for (const sliderFraction of [...zoomInSteps, ...zoomInSteps.toReversed()]) {
        const axisWidthPx = getAxisWidthPx(axisRange, getPxPerMinuteAtSliderFraction(sliderFraction, zoomRange));

        // When
        scrollablePart = getScrollablePart(scrollablePart, occupiedPart, axisWidthPx, VISIBLE_WIDTH_PX);

        // Then: everything is within reach, never less than the visible width
        const startRoomPx = (occupiedPart.startAxisFraction - scrollablePart.startAxisFraction) * axisWidthPx;
        const roomsPx = (scrollablePart.lengthAxisFraction - occupiedPart.lengthAxisFraction) * axisWidthPx;
        expect(startRoomPx).toBeGreaterThanOrEqual(0);
        expect(roomsPx).toBeGreaterThanOrEqual(startRoomPx);
        expect(scrollablePart.lengthAxisFraction * axisWidthPx).toBeGreaterThanOrEqual(VISIBLE_WIDTH_PX - 0.01);
        // And: once zoomed in, with a room at both ends that is wide enough to click beside a mark, and no wider
        if (sliderFraction === 0) expect(scrollablePart).toEqual(WHOLE_AXIS_PART);
        if (sliderFraction < 0.5) continue;
        for (const roomPx of [startRoomPx, roomsPx - startRoomPx]) {
          expect(roomPx).toBeGreaterThanOrEqual(0.029 * VISIBLE_WIDTH_PX);
          expect(roomPx).toBeLessThanOrEqual(0.081 * VISIBLE_WIDTH_PX);
        }
      }
    },
  );

  it("changes seldom while zooming: each change costs the style of every item", () => {
    // Given
    const axisRange = getAxisRangeAround(AXIS_RANGES["2.5 years"]);
    const occupiedPart = getPartOf(axisRange, AXIS_RANGES["2.5 years"]);
    const zoomRange = getZoomRange(axisRange, VISIBLE_WIDTH_PX);
    const scrollableParts = new Set([WHOLE_AXIS_PART]);
    let scrollablePart = WHOLE_AXIS_PART;

    // When: zoomed in from the whole axis to half minutes in 1,000 steps
    for (let stepIndex = 0; stepIndex <= 1000; stepIndex++) {
      const pxPerMinute = getPxPerMinuteAtSliderFraction(stepIndex / 1000, zoomRange);
      const axisWidthPx = getAxisWidthPx(axisRange, pxPerMinute);
      scrollablePart = getScrollablePart(scrollablePart, occupiedPart, axisWidthPx, VISIBLE_WIDTH_PX);
      scrollableParts.add(scrollablePart);
    }

    // Then
    expect(scrollableParts.size).toBeLessThan(40);
  });

  it("changes seldom also where everything on the axis is in sight at once", () => {
    // Given: two minutes of photos on an axis over a quarter of an hour
    const occupiedPart = { startAxisFraction: 0.4, lengthAxisFraction: 2 / 15 };
    let scrollablePart = WHOLE_AXIS_PART;
    let changeCount = 0;

    // When: zoomed in to where the photos fill the visible width, and out again, by 2 % a step, as a pinch does
    for (const stepDirection of [1, -1])
      for (let stepIndex = 0; stepIndex < 100; stepIndex++) {
        const axisWidthPx = VISIBLE_WIDTH_PX * 1.02 ** (stepDirection === 1 ? stepIndex : 99 - stepIndex);
        const nextPart = getScrollablePart(scrollablePart, occupiedPart, axisWidthPx, VISIBLE_WIDTH_PX);
        if (nextPart !== scrollablePart) changeCount++;
        scrollablePart = nextPart;
      }

    // Then
    expect(changeCount).toBeLessThan(30);
  });

  it("puts what is narrower than the visible width in its middle", () => {
    // Given: a photo in the middle of ten minutes, zoomed in to 2,400 pixels
    const occupiedPart = { startAxisFraction: 0.5, lengthAxisFraction: 0 };

    // When
    const scrollablePart = getScrollablePart(WHOLE_AXIS_PART, occupiedPart, 2400, 1200);

    // Then
    expect(scrollablePart.startAxisFraction + scrollablePart.lengthAxisFraction / 2).toBeCloseTo(0.5, 10);
    expect(scrollablePart.lengthAxisFraction).toBeCloseTo(0.5 * 1.15, 10);
    expect(getScrollablePart(scrollablePart, occupiedPart, 2400, 1200)).toBe(scrollablePart);
  });

  it("is also where a part laid out ends, and that part stays while one scrolls there", () => {
    // Given: ten million pixels, of which one can scroll to the middle three fifths
    const axisWidthPx = 10_000_000;
    const scrollablePart = { startAxisFraction: 0.2, lengthAxisFraction: 0.6 };
    const lastPartInSight = { startAxisFraction: 0.7999, lengthAxisFraction: 0.0001 };

    // When
    const laidOutPart = getLaidOutPart(WHOLE_AXIS_PART, lastPartInSight, axisWidthPx, scrollablePart);

    // Then
    expect(laidOutPart.startAxisFraction + laidOutPart.lengthAxisFraction).toBeCloseTo(0.8, 10);
    expect(getLaidOutPart(laidOutPart, lastPartInSight, axisWidthPx, scrollablePart)).toBe(laidOutPart);
  });
});

describe("the stretch of time an axis spans", () => {
  it("leaves room for the marks at both ends when it is drawn as a whole, also over years", () => {
    // Given: a photo each at the start and the end of two and a half years
    const { startPlainDateTimeMs, endPlainDateTimeMs } = AXIS_RANGES["2.5 years"];
    const createPhoto = (photoPlainDateTimeMs: number) => ({
      startPlainDateTimeMs: photoPlainDateTimeMs,
      endPlainDateTimeMs: null,
    });
    const sessionView = {
      session: {},
      sources: [createPhoto(startPlainDateTimeMs), createPhoto(endPlainDateTimeMs)],
      diaryEntries: [],
    } as unknown as Parameters<typeof getAxisRange>[0];

    // When
    const axisRange = getAxisRange(sessionView)!;

    // Then: half a diamond (6 px) fits beside each
    expect(getAxisDurationMs(axisRange)).toBeGreaterThan(endPlainDateTimeMs - startPlainDateTimeMs);
    expect(getAxisFraction(axisRange, startPlainDateTimeMs) * VISIBLE_WIDTH_PX).toBeGreaterThan(6);
    expect((1 - getAxisFraction(axisRange, endPlainDateTimeMs)) * VISIBLE_WIDTH_PX).toBeGreaterThan(6);
  });
});

/** Where a stretch of time lies on an axis. */
function getPartOf(axisRange: AxisRange, range: AxisRange) {
  return {
    startAxisFraction: getAxisFraction(axisRange, range.startPlainDateTimeMs),
    lengthAxisFraction: getAxisDurationMs(range) / getAxisDurationMs(axisRange),
  };
}

/** An axis from a local date and time on, as long as the duration says. */
function createAxisRange(start: string, duration: Temporal.DurationLike): AxisRange {
  const startDateTime = Temporal.PlainDateTime.from(start);
  return {
    startPlainDateTimeMs: toPlainDateTimeMs(startDateTime),
    endPlainDateTimeMs: toPlainDateTimeMs(startDateTime.add(duration)),
  };
}

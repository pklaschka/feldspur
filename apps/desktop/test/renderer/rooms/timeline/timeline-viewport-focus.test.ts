// @vitest-environment happy-dom
/**
 * Room “Zeitachse”, focus on an axis that is laid out only in part (`rooms/timeline/axis/timelineViewport.ts`): what lies
 * outside that part is brought into view, what reaches into it stays where it is, also under a click.
 */
import { toPlainDateTimeMs } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { TimelineViewport } from "../../../../src/renderer/rooms/timeline/axis/timelineViewport.ts";
import { formatPercent } from "../../../../src/renderer/model/axisRange.ts";

const VISIBLE_WIDTH_PX = 1000;
const TWO_YEARS = {
  startPlainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2024-03-05T10:00")),
  endPlainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-03-05T10:00")),
};

describe("focus on a long axis", () => {
  let scroller: HTMLElement;
  let viewport: TimelineViewport;
  let detach: () => void;
  beforeEach(() => {
    // Given: the closest zoom in the middle of two years, so the part laid out begins well after the axis does
    scroller = document.body.appendChild(document.createElement("div"));
    Object.defineProperty(scroller, "clientWidth", { value: VISIBLE_WIDTH_PX });
    viewport = new TimelineViewport(TWO_YEARS, TWO_YEARS);
    detach = viewport.attach(scroller);
    viewport.zoomToSliderFraction(1);
    viewport.scrollToAxisFraction(0.5);
  });
  afterEach(() => {
    detach();
    scroller.remove();
  });

  const focusItem = (startAxisFraction: number, lengthAxisFraction: number) => {
    const item = scroller.appendChild(document.createElement("button"));
    item.style.setProperty("--start-axis-fraction", formatPercent(startAxisFraction));
    item.style.setProperty("--length-axis-fraction", formatPercent(lengthAxisFraction));
    item.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
  };

  it.each`
    item                                              | startAxisFraction | lengthAxisFraction | expectedStartAxisFraction
    ${"begins before the part laid out, reaches in"}  | ${0.4}            | ${0.11}            | ${0.5}
    ${"lies wholly before the part that is laid out"} | ${0.1}            | ${0.0001}          | ${0.1}
  `(
    "an item that $item: the view begins at $expectedStartAxisFraction",
    ({ startAxisFraction, lengthAxisFraction, expectedStartAxisFraction }) => {
      // When
      focusItem(startAxisFraction, lengthAxisFraction);
      // Then
      expect(viewport.getViewState().viewportStartAxisFraction).toBeCloseTo(expectedStartAxisFraction, 4);
    },
  );
});

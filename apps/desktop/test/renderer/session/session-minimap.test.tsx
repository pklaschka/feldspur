// @vitest-environment happy-dom
/**
 * The strip with the whole session (`apps/desktop/src/renderer/session`): its marks, and the strip as a slider that
 * asks for a time (without `onSeek` it is the minimap, tested in `room-timeline.test.tsx`). Also the way from a point
 * of a file to the time axis.
 */
import { MINUTE_DURATION_MS, toPlainDateTimeMs } from "@feldspur/core/time";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { playback } from "../../../src/renderer/platform/index.ts";
import { Minimap } from "../../../src/renderer/session/minimap/Minimap.tsx";
import { getMinimapMarks } from "../../../src/renderer/session/minimap/minimapMarks.ts";
import { getPlainDateTimeMsAtMediaMs } from "../../../src/renderer/session/placement.ts";
import { interact, mount } from "../ui/ui-render.tsx";

const TEN_O_CLOCK = Date.UTC(2026, 8, 14, 10);

let unmount = () => {};
afterEach(() => {
  unmount();
  playback.reset();
});

describe("marks of the strip with the whole session", () => {
  it("draws a bar for a file with a length and a dot for one at a moment, and leaves out the rest", () => {
    const { bars, dots } = getMinimapMarks([
      { id: "sound", sourceKind: "audio", startPlainDateTimeMs: at(0), endPlainDateTimeMs: at(5) },
      { id: "photo", sourceKind: "photo", startPlainDateTimeMs: at(1), endPlainDateTimeMs: null },
      { id: "empty", sourceKind: "video", startPlainDateTimeMs: at(2), endPlainDateTimeMs: at(2) },
      { id: "scan", sourceKind: "diary", startPlainDateTimeMs: at(3), endPlainDateTimeMs: null },
      { id: "untimed", sourceKind: "photo", startPlainDateTimeMs: null, endPlainDateTimeMs: null },
    ]);
    expect(bars).toEqual([
      { id: "sound", sourceKind: "audio", startPlainDateTimeMs: at(0), endPlainDateTimeMs: at(5) },
    ]);
    expect(dots.map((dot) => dot.id)).toEqual(["photo", "empty"]);
  });
});

describe("strip with the whole session as a slider", () => {
  it.each`
    key             | minutes | direction
    ${"ArrowLeft"}  | ${29}   | ${"earlier"}
    ${"ArrowRight"} | ${31}   | ${"later"}
    ${"PageDown"}   | ${20}   | ${"earlier"}
    ${"PageUp"}     | ${40}   | ${"later"}
  `("asks with $key for the time at minute $minutes, stepping $direction", async ({ key, minutes, direction }) => {
    const { onSeek, pressKey } = await mountSeekableMinimap(at(30));
    await pressKey(key);
    expect(onSeek).toHaveBeenCalledExactlyOnceWith(at(minutes), direction);
  });

  it.each`
    key       | minutes | direction
    ${"Home"} | ${0}    | ${"later"}
    ${"End"}  | ${60}   | ${"earlier"}
  `(
    "asks with $key for the time at minute $minutes, an end of the session, and $direction from there",
    async ({ key, minutes, direction }) => {
      const { onSeek, pressKey } = await mountSeekableMinimap(at(30));
      await pressKey(key);
      expect(onSeek).toHaveBeenCalledExactlyOnceWith(at(minutes), direction);
    },
  );

  it("leaves keys with Alt to the commands and stays inside the session", async () => {
    const { onSeek, pressKey } = await mountSeekableMinimap(at(60));
    await pressKey("ArrowLeft", { altKey: true });
    expect(onSeek).not.toHaveBeenCalled();
    await pressKey("ArrowRight");
    expect(onSeek).toHaveBeenCalledExactlyOnceWith(at(60), "later");
  });

  it.each`
    clientX | minutes | place
    ${350}  | ${30}   | ${"in the middle"}
    ${0}    | ${0}    | ${"before the session"}
    ${700}  | ${60}   | ${"after the session"}
  `("asks with a click $place for the time there", async ({ clientX, minutes }) => {
    const { slider, onSeek } = await mountSeekableMinimap(null);
    // 70 minutes on 700 pixels.
    slider.getBoundingClientRect = () => new DOMRect(0, 0, 700, 40);
    await interact(() => slider.dispatchEvent(new MouseEvent("click", { clientX, bubbles: true })));
    expect(onSeek).toHaveBeenCalledExactlyOnceWith(at(minutes));
  });

  it("follows the shared playback without a position of its own", async () => {
    const { slider, playhead } = await mountSeekableMinimap();
    expect(playhead.hidden).toBe(true);
    expect(slider.getAttribute("aria-valuetext")).toBe("keine Uhrzeit");
    act(() => playback.seek(at(30)));
    expect(playhead.hidden).toBe(false);
    expect(slider.getAttribute("aria-valuetext")).toBe("10:30");
    expect(slider.getAttribute("aria-valuenow")).toBe("1800");
  });

  it("stands at the position given, whatever the playback does", async () => {
    const { slider, playhead } = await mountSeekableMinimap(at(15));
    act(() => playback.seek(at(30)));
    expect(slider.getAttribute("aria-valuetext")).toBe("10:15");
    expect(playhead.style.getPropertyValue("--axis-fraction")).toBe("28.57142857%");
  });
});

describe("from a point of a file to the time axis", () => {
  it("counts from the start of the file, and knows no moment for a file without a position", () => {
    expect(getPlainDateTimeMsAtMediaMs({ startPlainDateTimeMs: at(0) }, 1500)).toBe(at(0) + 1500);
    expect(getPlainDateTimeMsAtMediaMs({ startPlainDateTimeMs: null }, 1500)).toBeNull();
  });
});

describe("episodes on the strip", () => {
  it("draws one stroke per episode at its place, and none for a session without episodes", async () => {
    // Given: a session from 10:00 to 11:00 with an episode from 10:00 to 10:30; the axis spans 9:55 to 11:05
    const mounted = await mount(
      <Minimap
        contentRange={{ startPlainDateTimeMs: at(0), endPlainDateTimeMs: at(60) }}
        bars={[]}
        dots={[]}
        episodes={[{ index: 1, startPlainDateTimeMs: at(0), endPlainDateTimeMs: at(30) }]}
        onSeek={() => {}}
      />,
    );
    unmount = mounted.unmount;
    // Then: one stroke that starts where the session starts and is 30 of the axis' 70 minutes long
    const strokes = [...mounted.host.querySelectorAll<HTMLElement>('[class*="episode"]')];
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.style.getPropertyValue("--axis-fraction")).toBe("7.14285714%");
    expect(strokes[0]!.style.getPropertyValue("--length-axis-fraction")).toBe("42.85714286%");
    // When: the same strip without episodes
    mounted.unmount();
    const { slider } = await mountSeekableMinimap(at(30));
    // Then
    expect(slider.querySelectorAll('[class*="episode"]')).toHaveLength(0);
  });
});

describe("strip with a session past midnight", () => {
  it("names the days in front of the times, on the tick at midnight and for the slider", async () => {
    // Given: a session from 14.09. 12:29 to 15.09. 12:29
    const mounted = await mount(
      <Minimap
        contentRange={{ startPlainDateTimeMs: at(149), endPlainDateTimeMs: at(149 + 24 * 60) }}
        bars={[]}
        dots={[]}
        episodes={null}
        positionPlainDateTimeMs={at(15 * 60)}
        onSeek={() => {}}
      />,
    );
    unmount = mounted.unmount;
    // Then
    expect(mounted.host.querySelector("p > span:last-child")!.textContent).toBe(
      "14.09.\u00a012:29\u00a0– 15.09.\u00a012:29",
    );
    expect(mounted.host.querySelector("[data-visually-hidden]")!.textContent).toBe(
      "Der Einsatz reicht von 14.09.\u00a012:29 bis 15.09.\u00a012:29",
    );
    expect(mounted.host.querySelector('[role="slider"]')!.getAttribute("aria-valuetext")).toBe("15.09.\u00a001:00");
    const tickTexts = [...mounted.host.querySelectorAll('[role="slider"] [aria-hidden] > time')].map(
      (tick) => tick.textContent,
    );
    expect(tickTexts).toContain("15.09.");
    expect(tickTexts).not.toContain("00:00");
  });

  it("names the days without a year while the content ends before New Year, though the axis reaches into it", async () => {
    // Given: a session that ends on 31.12. a minute before midnight, and the margin of the axis in the new year
    const startPlainDateTimeMs = toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-12-30T12:00"));
    const endPlainDateTimeMs = toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-12-31T23:59"));
    const mounted = await mount(
      <Minimap
        contentRange={{ startPlainDateTimeMs, endPlainDateTimeMs }}
        bars={[]}
        dots={[]}
        episodes={null}
        positionPlainDateTimeMs={startPlainDateTimeMs}
        onSeek={() => {}}
      />,
    );
    unmount = mounted.unmount;
    // Then
    const midnightTexts = [...mounted.host.querySelectorAll('[role="slider"] [aria-hidden] > time')]
      .map((tick) => tick.textContent)
      .filter((tickText) => tickText.includes("."));
    expect(midnightTexts).toEqual(["31.12.", "01.01."]);
  });

  it("names no day while nobody knows the session's", async () => {
    // Given: the same stretch of time, on a day that says nothing
    const mounted = await mount(
      <Minimap
        contentRange={{ startPlainDateTimeMs: at(149), endPlainDateTimeMs: at(149 + 24 * 60), isDateUnknown: true }}
        bars={[]}
        dots={[]}
        episodes={null}
        positionPlainDateTimeMs={at(15 * 60)}
        onSeek={() => {}}
      />,
    );
    unmount = mounted.unmount;
    // Then
    expect(mounted.host.textContent).toContain("12:29");
    expect(mounted.host.textContent).toContain("00:00");
    expect(mounted.host.textContent).not.toMatch(/\d\d\.\d\d\./);
    expect(mounted.host.querySelector('[role="slider"]')!.getAttribute("aria-valuetext")).toBe("01:00");
  });

  it("names only times for a session on one day", async () => {
    const { slider } = await mountSeekableMinimap(at(30));
    expect(slider.parentElement!.querySelector("p > span:last-child")!.textContent).toBe("10:00\u00a0– 11:00");
  });
});

/** The strip of a session from 10:00 to 11:00 as a slider; the axis spans 9:55 to 11:05. */
async function mountSeekableMinimap(positionPlainDateTimeMs?: number | null) {
  const onSeek = vi.fn();
  const mounted = await mount(
    <Minimap
      contentRange={{ startPlainDateTimeMs: at(0), endPlainDateTimeMs: at(60) }}
      bars={[]}
      dots={[]}
      episodes={null}
      positionPlainDateTimeMs={positionPlainDateTimeMs}
      onSeek={onSeek}
    />,
  );
  unmount = mounted.unmount;
  const slider = mounted.host.querySelector<HTMLElement>('[role="slider"]')!;
  const pressKey = (key: string, modifiers: KeyboardEventInit = {}) =>
    interact(() => slider.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ...modifiers })));
  return { slider, onSeek, pressKey, playhead: mounted.host.querySelector<HTMLElement>("[data-playhead]")! };
}

function at(minutes: number) {
  return TEN_O_CLOCK + minutes * MINUTE_DURATION_MS;
}

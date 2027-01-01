// @vitest-environment happy-dom
/**
 * The seek bar of a recording below a video in the lightbox (`session/video/RecordingSeekBar.tsx`) and the tooltip above it
 * that names the position pointed at (`SeekBarPointerTooltip.tsx`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { VideoLightboxPlayback } from "../../../src/renderer/session/index.ts";
import { RecordingSeekBar } from "../../../src/renderer/session/video/RecordingSeekBar.tsx";
import { interact, mount } from "../ui/ui-render.tsx";

/** The seek bar's place in the window: happy-dom knows no layout. */
const SEEK_BAR_BOUNDS = { left: 0, top: 0, width: 1000, height: 40 };
const RECORDING_DURATION_MS = toMilliseconds({ seconds: 100 });
const TRANSCRIPT_LINES = [{ atMediaMs: 8800, speaker: "IV", text: "Und wie lange stehen Sie schon hier?" }];

/** The tooltips the browser shows at the moment: happy-dom knows no popovers. */
let openPopovers: Set<Element>;
/** Whether the keyboard brought the focus to the seek bar, as `:focus-visible` says it. */
let isFocusByKeyboard: boolean;
let unmount = () => {};

beforeEach(() => {
  openPopovers = new Set();
  isFocusByKeyboard = false;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(SEEK_BAR_BOUNDS as DOMRect);
  Object.assign(HTMLElement.prototype, {
    showPopover(this: HTMLElement) {
      openPopovers.add(this);
    },
    hidePopover(this: HTMLElement) {
      openPopovers.delete(this);
    },
  });
  const matchesSelector = Element.prototype.matches;
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) {
    if (selector === ":popover-open") return openPopovers.has(this);
    if (selector === ":focus-visible") return isFocusByKeyboard && document.activeElement === this;
    return matchesSelector.call(this, selector);
  });
});

afterEach(() => {
  unmount();
  vi.restoreAllMocks();
});

describe("the tooltip above the seek bar of a recording", () => {
  it("stands exactly at the playhead for the keyboard and names the transcript line marked there", async () => {
    // Given: a paused playback between two whole seconds, a tenth of a second behind the mark of a transcript line
    const { slider, getTooltip, getTooltipAnchor } = await mountRecordingSeekBar(8900);

    // When: the keyboard brings the focus to the seek bar
    isFocusByKeyboard = true;
    await interact(() => slider.focus());

    // Then: the tooltip is anchored where the playhead is, not at the whole second before it, and names the line
    expect(openPopovers.has(getTooltip())).toBe(true);
    expect(Number.parseFloat(getTooltipAnchor().style.getPropertyValue("--pointed-fraction"))).toBeCloseTo(8.9);
    expect(getTooltip().textContent).toContain("IV: Und wie lange stehen Sie schon hier?");
  });

  it("stays when a press with the pointer brings the focus to the seek bar", async () => {
    // Given: the pointer over the seek bar, the tooltip at its position
    const { slider, getTooltip } = await mountRecordingSeekBar(0);
    await interact(() => void slider.dispatchEvent(new MouseEvent("pointermove", { clientX: 250, bubbles: true })));
    expect(openPopovers.has(getTooltip())).toBe(true);

    // When: a press focuses the seek bar, which the browser does not show as a focus of the keyboard
    await interact(() => slider.focus());

    // Then: the pointer is still over the seek bar, and so is the tooltip
    expect(openPopovers.has(getTooltip())).toBe(true);
    expect(getTooltip().textContent).toContain("Stelle 0:25");

    // When: the pointer leaves
    await interact(() => void slider.dispatchEvent(new MouseEvent("pointerout", { bubbles: true })));

    // Then
    expect(openPopovers.has(getTooltip())).toBe(false);
  });
});

/** Mounts the seek bar of a recording of 100 s without a place on the time axis, its playback paused at a position. */
async function mountRecordingSeekBar(positionMediaMs: number) {
  const playback: VideoLightboxPlayback = {
    subscribe: () => () => {},
    getSnapshot: () => ({ positionMediaMs, isPlaying: false }),
    seek: () => {},
  };
  const mounted = await mount(
    <RecordingSeekBar
      playback={playback}
      canSeek
      recordingDurationMs={RECORDING_DURATION_MS}
      startPlainDateTimeMs={null}
      sourceKind="video"
      loudnessValues={null}
      transcriptLines={TRANSCRIPT_LINES}
    />,
  );
  unmount = mounted.unmount;
  return {
    slider: mounted.host.querySelector<HTMLElement>('[role="slider"]')!,
    getTooltip: () => mounted.host.querySelector<HTMLElement>("[popover]")!,
    getTooltipAnchor: () => mounted.host.querySelector<HTMLElement>("[popover]")!.previousElementSibling as HTMLElement,
  };
}

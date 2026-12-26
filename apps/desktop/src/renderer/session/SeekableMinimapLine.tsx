import { useLingui } from "@lingui/react/macro";
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { onPosition, playback } from "../platform/index.ts";
import { getPlainDateTimeMsAtAxisFraction, type AxisRange } from "./axisRange.ts";
import { formatMoment } from "./moment.ts";

/** Properties of `SeekableMinimapLine`. */
export interface SeekableMinimapLineProps {
  className: string;
  /** The stretch of time the line spans from edge to edge. */
  axisRange: AxisRange;
  /** From when to when the session's content reaches; a click beside it counts as its nearer end. */
  contentRange: AxisRange;
  /** As in `Minimap`: the time it stands at, `null` for none; left out, it follows the shared playback. */
  positionPlainDateTimeMs: number | null | undefined;
  /** As in `Minimap`: the time asked for, and for a key that steps, which way it stepped. */
  onSeek: (plainDateTimeMs: number, direction?: MinimapSeekDirection) => void;
  children: ReactNode;
}

/** How far the arrow keys go. */
const STEP_DURATION_MS = toMilliseconds({ minutes: 1 });

/** How far Page Up and Page Down go. */
const LARGE_STEP_DURATION_MS = toMilliseconds({ minutes: 10 });

/** Which way a key on the strip steps through the session. */
const MINIMAP_SEEK_DIRECTIONS = {
  /** Towards the start of the session (←, ↓, Page Down). */
  earlier: -1,
  /** Towards its end (→, ↑, Page Up). */
  later: 1,
} as const satisfies Record<string, 1 | -1>;

/**
 * Which way a key on the strip steps: a key of `MINIMAP_SEEK_DIRECTIONS`. Whoever hears `onSeek` can go on in that
 * direction where the time asked for is not one it takes (a stretch in which nothing was recorded).
 */
export type MinimapSeekDirection = keyof typeof MINIMAP_SEEK_DIRECTIONS;

/** The keys that step from the time the strip stands at: how far, and which way. */
const STEP_KEYS = {
  ArrowLeft: { stepDurationMs: STEP_DURATION_MS, direction: "earlier" },
  ArrowDown: { stepDurationMs: STEP_DURATION_MS, direction: "earlier" },
  ArrowRight: { stepDurationMs: STEP_DURATION_MS, direction: "later" },
  ArrowUp: { stepDurationMs: STEP_DURATION_MS, direction: "later" },
  PageDown: { stepDurationMs: LARGE_STEP_DURATION_MS, direction: "earlier" },
  PageUp: { stepDurationMs: LARGE_STEP_DURATION_MS, direction: "later" },
} as const satisfies Record<string, { stepDurationMs: number; direction: MinimapSeekDirection }>;

/**
 * The keys that go to an end of the session's content, whatever the strip stands at, and which way it goes on from
 * there: the session may begin with something other than a recording, and Home then means the first one.
 */
const END_KEYS = {
  Home: { rangeEnd: "startPlainDateTimeMs", direction: "later" },
  End: { rangeEnd: "endPlainDateTimeMs", direction: "earlier" },
} as const satisfies Record<string, { rangeEnd: keyof AxisRange; direction: MinimapSeekDirection }>;

/**
 * The line of the `Minimap` as a slider over the times of the session: a click asks for the time under the pointer, ←
 * and → go a minute, Page Up and Page Down ten, Home and End to the ends of the session. It only asks (`onSeek`); where
 * it stands is said by the position alone. A key that steps also says which way, so whoever answers can carry on across
 * a stretch it does not take.
 */
export function SeekableMinimapLine(props: SeekableMinimapLineProps) {
  const { t } = useLingui();
  const { axisRange, contentRange, positionPlainDateTimeMs, onSeek } = props;
  const lineRef = useSliderValueFollowingPosition(contentRange, positionPlainDateTimeMs);
  const seekToPointer = (event: MouseEvent<HTMLDivElement>) => {
    const lineBox = event.currentTarget.getBoundingClientRect();
    if (lineBox.width === 0) return;
    const pointerAxisFraction = (event.clientX - lineBox.left) / lineBox.width;
    onSeek(Math.round(clampToRange(contentRange, getPlainDateTimeMsAtAxisFraction(axisRange, pointerAxisFraction))));
  };
  const seekWithKey = (event: KeyboardEvent<HTMLDivElement>) => {
    // With Alt, Ctrl or ⌘ the keys belong to commands (Alt and ← goes back).
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (Object.hasOwn(END_KEYS, event.key)) {
      event.preventDefault();
      const { rangeEnd, direction } = END_KEYS[event.key as keyof typeof END_KEYS];
      return onSeek(contentRange[rangeEnd], direction);
    }
    if (!Object.hasOwn(STEP_KEYS, event.key)) return;
    event.preventDefault();
    // The slider keeps the key: Page Up and Page Down would also leaf through scan pages or diary entries below it.
    event.stopPropagation();
    const { stepDurationMs, direction } = STEP_KEYS[event.key as keyof typeof STEP_KEYS];
    const currentPlainDateTimeMs =
      (positionPlainDateTimeMs === undefined ? playback.get().positionPlainDateTimeMs : positionPlainDateTimeMs) ??
      contentRange.startPlainDateTimeMs;
    const steppedPlainDateTimeMs = currentPlainDateTimeMs + MINIMAP_SEEK_DIRECTIONS[direction] * stepDurationMs;
    onSeek(clampToRange(contentRange, steppedPlainDateTimeMs), direction);
  };
  return (
    <div
      ref={lineRef}
      className={props.className}
      role="slider"
      tabIndex={0}
      aria-valuemin={0}
      aria-valuemax={toSliderSeconds(contentRange, contentRange.endPlainDateTimeMs)}
      aria-valuenow={0}
      aria-label={t({
        comment: "Name of the slider on the strip with the whole session: the time of day one is at",
        message: "Uhrzeit im Einsatz",
      })}
      onClick={seekToPointer}
      onKeyDown={seekWithKey}
    >
      {props.children}
    </div>
  );
}

/**
 * Says to assistive technology which time the slider stands at. While something plays the position changes up to 60
 * times per second, so it is written to the element directly, and only when the minute read out changes.
 *
 * @param positionPlainDateTimeMs The time it stands at, `null` for none; `undefined`: the shared playback's.
 * @returns The ref for the slider.
 */
function useSliderValueFollowingPosition(
  { startPlainDateTimeMs, endPlainDateTimeMs }: AxisRange,
  positionPlainDateTimeMs: number | null | undefined,
) {
  const { i18n, t } = useLingui();
  const sliderRef = useRef<HTMLDivElement>(null);
  // Syncs the slider's value for assistive technology with the position given or, without one, with every change of the
  // shared playback, which lives outside React.
  useEffect(() => {
    let lastValueText: string | null = null;
    const contentRange = { startPlainDateTimeMs, endPlainDateTimeMs };
    const writeValue = (plainDateTimeMs: number | null) => {
      const slider = sliderRef.current;
      if (!slider) return;
      const valueText =
        plainDateTimeMs === null
          ? t({
              comment: "Read out for the slider on the strip with the whole session while it stands at no time",
              message: "keine Uhrzeit",
            })
          : formatMoment(plainDateTimeMs, contentRange, i18n.locale);
      if (valueText === lastValueText) return;
      lastValueText = valueText;
      slider.setAttribute(
        "aria-valuenow",
        String(toSliderSeconds(contentRange, plainDateTimeMs ?? startPlainDateTimeMs)),
      );
      slider.setAttribute("aria-valuetext", valueText);
    };
    if (positionPlainDateTimeMs !== undefined) return writeValue(positionPlainDateTimeMs);
    writeValue(playback.get().positionPlainDateTimeMs);
    return onPosition(writeValue);
  }, [startPlainDateTimeMs, endPlainDateTimeMs, positionPlainDateTimeMs, i18n, t]);
  return sliderRef;
}

/** A moment as the value of the slider: whole seconds from the start of the session's content, kept inside it. */
function toSliderSeconds(contentRange: AxisRange, plainDateTimeMs: number) {
  return Math.round(
    (clampToRange(contentRange, plainDateTimeMs) - contentRange.startPlainDateTimeMs) / SECOND_DURATION_MS,
  );
}

function clampToRange(range: AxisRange, plainDateTimeMs: number) {
  return Math.min(range.endPlainDateTimeMs, Math.max(range.startPlainDateTimeMs, plainDateTimeMs));
}

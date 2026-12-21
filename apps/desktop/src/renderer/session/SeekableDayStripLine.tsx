import { useLingui } from "@lingui/react/macro";
import { MINUTE_DURATION_MS, SECOND_DURATION_MS } from "@feldspur/core/time";
import { useEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { onPosition, playback } from "../platform/index.ts";
import { getPlainDateTimeMsAtAxisFraction, toHourMinutePlainTimeString, type AxisRange } from "./axisRange.ts";

/** How far Page Up and Page Down go. */
const LARGE_STEP_DURATION_MS = 10 * MINUTE_DURATION_MS;

/** The keys on the strip and the time each asks for, from the time it stands at and the stretch the content reaches. */
const SEEK_KEY_TARGETS = {
  ArrowLeft: (positionPlainDateTimeMs) => positionPlainDateTimeMs - MINUTE_DURATION_MS,
  ArrowDown: (positionPlainDateTimeMs) => positionPlainDateTimeMs - MINUTE_DURATION_MS,
  ArrowRight: (positionPlainDateTimeMs) => positionPlainDateTimeMs + MINUTE_DURATION_MS,
  ArrowUp: (positionPlainDateTimeMs) => positionPlainDateTimeMs + MINUTE_DURATION_MS,
  PageDown: (positionPlainDateTimeMs) => positionPlainDateTimeMs - LARGE_STEP_DURATION_MS,
  PageUp: (positionPlainDateTimeMs) => positionPlainDateTimeMs + LARGE_STEP_DURATION_MS,
  Home: (_positionPlainDateTimeMs, contentRange) => contentRange.startPlainDateTimeMs,
  End: (_positionPlainDateTimeMs, contentRange) => contentRange.endPlainDateTimeMs,
} as const satisfies Record<string, (positionPlainDateTimeMs: number, contentRange: AxisRange) => number>;

const clampToRange = (range: AxisRange, plainDateTimeMs: number) =>
  Math.min(range.endPlainDateTimeMs, Math.max(range.startPlainDateTimeMs, plainDateTimeMs));

/** Properties of `SeekableDayStripLine`. */
export interface SeekableDayStripLineProps {
  className: string;
  /** The stretch of time the line spans from edge to edge. */
  axisRange: AxisRange;
  /** From when to when the session's content reaches; a click beside it counts as its nearer end. */
  contentRange: AxisRange;
  /** As in `DayStrip`: the time it stands at, `null` for none; left out, it follows the shared playback. */
  positionPlainDateTimeMs: number | null | undefined;
  onSeek: (plainDateTimeMs: number) => void;
  children: ReactNode;
}

/**
 * The line of the `DayStrip` as a slider over the times of the session: a click asks for the time under the pointer, ←
 * and → go a minute, Page Up and Page Down ten, Home and End to the ends of the session. It only asks (`onSeek`); where
 * it stands is said by the position alone.
 */
export function SeekableDayStripLine(props: SeekableDayStripLineProps) {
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
    if (event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(SEEK_KEY_TARGETS, event.key)) return;
    event.preventDefault();
    const currentPlainDateTimeMs =
      positionPlainDateTimeMs === undefined ? playback.get().positionPlainDateTimeMs : positionPlainDateTimeMs;
    const getTargetPlainDateTimeMs = SEEK_KEY_TARGETS[event.key as keyof typeof SEEK_KEY_TARGETS];
    onSeek(
      clampToRange(
        contentRange,
        getTargetPlainDateTimeMs(currentPlainDateTimeMs ?? contentRange.startPlainDateTimeMs, contentRange),
      ),
    );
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

/** A moment as the value of the slider: whole seconds from the start of the session's content, kept inside it. */
const toSliderSeconds = (contentRange: AxisRange, plainDateTimeMs: number) =>
  Math.round((clampToRange(contentRange, plainDateTimeMs) - contentRange.startPlainDateTimeMs) / SECOND_DURATION_MS);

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
  const { t } = useLingui();
  const sliderRef = useRef<HTMLDivElement>(null);
  // Syncs the slider's value for assistive technology with the position given or, without one, with every change of the
  // shared playback, which lives outside React.
  useEffect(() => {
    let lastValueText: string | null = null;
    const writeValue = (plainDateTimeMs: number | null) => {
      const slider = sliderRef.current;
      if (!slider) return;
      const valueText =
        plainDateTimeMs === null
          ? t({
              comment: "Read out for the slider on the strip with the whole session while it stands at no time",
              message: "keine Uhrzeit",
            })
          : toHourMinutePlainTimeString(plainDateTimeMs);
      if (valueText === lastValueText) return;
      lastValueText = valueText;
      const contentRange = { startPlainDateTimeMs, endPlainDateTimeMs };
      slider.setAttribute(
        "aria-valuenow",
        String(toSliderSeconds(contentRange, plainDateTimeMs ?? startPlainDateTimeMs)),
      );
      slider.setAttribute("aria-valuetext", valueText);
    };
    if (positionPlainDateTimeMs !== undefined) return writeValue(positionPlainDateTimeMs);
    writeValue(playback.get().positionPlainDateTimeMs);
    return onPosition(writeValue);
  }, [startPlainDateTimeMs, endPlainDateTimeMs, positionPlainDateTimeMs, t]);
  return sliderRef;
}

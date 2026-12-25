/**
 * Small texts of the room “Ausgabe” that several of its parts write alike: an estimated duration, how long an
 * export took, the settings of the montage video as one line, and the name of each setting.
 */
import { roundToMultiple } from "@feldspur/core/round";
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { MINUTE_DURATION_MS, SECOND_DURATION_MS } from "@feldspur/core/time";
import type { ExportSettings, MontageQuality } from "../../../shared/api.ts";
import { formatDurationShort, formatVideoHeight } from "../../i18n/index.ts";

/** Seconds are estimates too: they are given in steps of this many, and never fewer. */
const ESTIMATED_SECONDS_STEP = 5;
const SECONDS_PER_MINUTE = MINUTE_DURATION_MS / SECOND_DURATION_MS;

/**
 * An estimated duration: from a minute on in whole minutes (“1 Minute”, “20 Minuten”), below in seconds in steps of five
 * (“40 Sekunden”). The sentence around it says “etwa”.
 */
export function formatEstimatedDuration(durationMs: number, i18n: I18n): string {
  const secondCount = Math.max(
    ESTIMATED_SECONDS_STEP,
    roundToMultiple(durationMs / SECOND_DURATION_MS, ESTIMATED_SECONDS_STEP),
  );
  if (secondCount < SECONDS_PER_MINUTE)
    return i18n._(
      msg({
        comment: "Room “Ausgabe”: an estimated duration below a minute, inside a sentence like “Dauert etwa {…}”",
        message: plural(secondCount, { one: "# Sekunde", other: "# Sekunden" }),
      }),
    );
  const minuteCount = Math.max(1, Math.round(durationMs / MINUTE_DURATION_MS));
  return i18n._(
    msg({
      comment: "Room “Ausgabe”: an estimated duration in whole minutes, inside a sentence like “Dauert etwa {…}”",
      message: plural(minuteCount, { one: "# Minute", other: "# Minuten" }),
    }),
  );
}

/** A duration that was needed, with short units: “13 Sek.”, “19 Min.”, “1 Std., 5 Min.”; at least a second. */
export const formatTookDuration = (durationMs: number, i18n: I18n): string =>
  formatDurationShort(Math.max(SECOND_DURATION_MS, durationMs), i18n.locale);

/** The quality levels in the middle of a line, lower case: “720p · 25 Bilder je Sekunde · ausgewogen”. */
const MONTAGE_QUALITY_INLINE_TEXT = {
  // lingui-set comment="Room “Ausgabe”: a quality level of the montage video inside a line of settings, lower case in German"
  small: msg`klein`,
  balanced: msg`ausgewogen`,
  high: msg`hoch`,
  // lingui-reset
} as const satisfies Record<MontageQuality, MessageDescriptor>;

/** The cut of the montage as the settings name it. */
export function formatMontageCut(isRealtime: boolean, i18n: I18n): string {
  return isRealtime
    ? i18n._(
        msg({ comment: "Room “Ausgabe”, video settings: the montage is as long as the session", message: "Echtzeit" }),
      )
    : i18n._(
        msg({
          comment: "Room “Ausgabe”, video settings: the montage skips the time between episodes",
          message: "Nach Episoden",
        }),
      );
}

/** The sound of the montage video as one phrase: mixed or main source only, with or without a track per device. */
export function formatMontageAudio(
  settings: Pick<ExportSettings, "mixAudio" | "deviceTracks">,
  i18n: I18n,
  withDeviceTracks = true,
): string {
  const mix = settings.mixAudio
    ? i18n._(
        msg({
          comment: "Room “Ausgabe”, video settings: the sound of all devices is mixed",
          message: "Ton aller Geräte gemischt",
        }),
      )
    : i18n._(
        msg({
          comment: "Room “Ausgabe”, video settings: only the main source is heard",
          message: "Nur Ton der Hauptquelle",
        }),
      );
  if (!withDeviceTracks || !settings.deviceTracks) return mix;
  return i18n._(
    msg({
      comment: "Room “Ausgabe”, video settings: {mix}: “Ton aller Geräte gemischt” or “Nur Ton der Hauptquelle”",
      message: `${mix}, dazu eine Tonspur je Gerät`,
    }),
  );
}

/**
 * The settings of the montage video as one line: “720p · 25 Bilder je Sekunde · ausgewogen · Echtzeit · Ton aller
 * Geräte gemischt”.
 *
 * @param isRealtime The cut this session gets; without episodes real time, whatever the default says.
 */
export function formatMontageVideoSettings(settings: ExportSettings, isRealtime: boolean, i18n: I18n): string {
  const { videoFps } = settings;
  return [
    formatVideoHeight(settings.videoHeight),
    i18n._(
      msg({
        comment: "Room “Ausgabe”, line of video settings; {videoFps}: frames per second like 25",
        message: `${videoFps} Bilder je Sekunde`,
      }),
    ),
    i18n._(MONTAGE_QUALITY_INLINE_TEXT[settings.videoQuality]),
    formatMontageCut(isRealtime, i18n),
    formatMontageAudio(settings, i18n, false),
  ].join(" · ");
}

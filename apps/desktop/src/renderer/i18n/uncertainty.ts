/**
 * How exactly a time is known, in words: a ± uncertainty with its unit (“± 1 s”, “auf 0,1 s genau”) and the choices of
 * a precision (“auf 1 s”, “auf 5 Min.”). Every place that names or offers a precision writes it here, so the material
 * and the timeline say it alike, as the design does.
 */
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { MINUTE_DURATION_MS } from "@feldspur/core/time";
import { formatDurationShort, formatSecondsDigits } from "./format.ts";

/**
 * The choices of a precision with their words (“auf 1 s”, “auf 5 s”, “auf 30 s”), in the order of the table, for a
 * `Segmented`.
 *
 * @param uncertaintyMsByPrecision Per precision the ± in milliseconds it stands for, the most exact first.
 * @param i18n The catalog of the UI language.
 */
export function getPrecisionChoices<PrecisionLevel extends string>(
  uncertaintyMsByPrecision: Readonly<Record<PrecisionLevel, number>>,
  i18n: I18n,
): { value: PrecisionLevel; label: string }[] {
  // `Object.keys` widens the table's keys to `string`; they are exactly its precisions.
  return (Object.keys(uncertaintyMsByPrecision) as PrecisionLevel[]).map((precision) => ({
    value: precision,
    label: formatPrecisionChoice(uncertaintyMsByPrecision[precision], i18n),
  }));
}

/**
 * Formats a ± uncertainty with its unit, as the design writes it: below a minute in seconds with up to two decimals
 * and “s” (“0,1 s”, “1 s”, “30 s”), since `Intl` would write “Sek.”; from a minute on in whole minutes and hours
 * (“1 Min.”, “15 Min.”).
 *
 * @param uncertaintyMs The ± in milliseconds (`EvidenceView.uncertaintyMs`, `AnchorView.uncertaintyMs`).
 * @param i18n The catalog of the UI language.
 */
export function formatUncertainty(uncertaintyMs: number, i18n: I18n): string {
  if (uncertaintyMs >= MINUTE_DURATION_MS) return formatDurationShort(uncertaintyMs, i18n.locale);
  const uncertaintySeconds = formatSecondsDigits(uncertaintyMs, i18n.locale, { maximumFractionDigits: 2 });
  return i18n._(
    msg({
      comment: "A ± uncertainty below a minute with its unit; {uncertaintySeconds}: seconds like 0,1 or 30",
      // A space that does not break: the number and “s” stay on one line.
      message: `${uncertaintySeconds} s`,
    }),
  );
}

/**
 * The question above the choices of a precision, wherever a time of day is typed by hand (material, sidebar of a file,
 * “Anker setzen”), so it reads the same everywhere.
 */
export const PRECISION_QUESTION = msg({
  comment: "Label above the choices of how exactly a typed time of day is known (“auf 1 Min.”, “auf 5 Min.”)",
  message: "Wie genau?",
});

/**
 * Formats one choice of how exactly a time is known, as the design writes it: “auf 1 s”, “auf 5 Min.”.
 *
 * @param uncertaintyMs The ± in milliseconds the choice stands for.
 * @param i18n The catalog of the UI language.
 */
export function formatPrecisionChoice(uncertaintyMs: number, i18n: I18n): string {
  const uncertainty = formatUncertainty(uncertaintyMs, i18n);
  return i18n._(
    msg({
      comment:
        "A choice of how exactly a time is known (“Wie genau?”); {uncertainty}: a length with its unit, like “1 s” or “5 Min.”",
      message: `auf ${uncertainty}`,
    }),
  );
}

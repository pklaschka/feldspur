/**
 * Where a recording stands in the montage, also if the montage leaves out its beginning or all of it. A montage runs
 * from the first to the last episode or event; idle time (= „Leerlauf“) outside of that makes it no longer. A recording
 * that lies there is still part of the session: the session transcript (`session-transcript-entries.ts`) and the
 * companion log (`companion-log.ts`) name it and say why it cannot be heard.
 */
import type { MontagePlan, Placement } from "@feldspur/core";
import type { PlainDateTimeMs } from "@feldspur/core/time";

/** How much of a recording the montage leaves out, each with the sentence of the session transcript. */
const MONTAGE_OMISSIONS = {
  /** All of it: it ends before the montage begins. */
  endsBeforeMontage: (reasonText: string) =>
    `Nicht im Montagevideo: Die Aufnahme liegt vor dessen Beginn und ist ${reasonText}.`,
  /** All of it: it begins after the montage has ended. */
  beginsAfterMontage: (reasonText: string) =>
    `Nicht im Montagevideo: Die Aufnahme liegt nach dessen Ende und ist ${reasonText}.`,
  /** Its first part: the montage begins while it is running. */
  beginsBeforeMontage: (reasonText: string) =>
    `Das Montagevideo setzt erst später in der Aufnahme ein. Der Teil davor ist ${reasonText}.`,
} as const satisfies Record<string, (reasonText: string) => string>;
/** How much of a recording the montage leaves out: a key of `MONTAGE_OMISSIONS`. */
export type MontageOmission = keyof typeof MONTAGE_OMISSIONS;

/**
 * The position in the montage video for a time of day within a recording. What lies before the montage begins stands at
 * its beginning, what lies after its end stands at its end.
 *
 * @returns null if there is no montage at all.
 */
export function getClampedMontageMs(plan: MontagePlan, plainDateTimeMs: PlainDateTimeMs): number | null {
  const firstSegment = plan.segments[0];
  if (!firstSegment) return null;
  if (plainDateTimeMs < firstSegment.startPlainDateTimeMs) return 0;
  return plan.toMontageMs(plainDateTimeMs) ?? plan.durationMs;
}

/** What the montage leaves out of a recording, seen from its beginning; null if it can be heard from there on. */
export function findMontageOmission(
  plan: MontagePlan,
  { startPlainDateTimeMs, endPlainDateTimeMs }: Pick<Placement, "startPlainDateTimeMs" | "endPlainDateTimeMs">,
): MontageOmission | null {
  const firstSegment = plan.segments[0];
  const lastSegment = plan.segments.at(-1);
  if (!firstSegment || !lastSegment) return null;
  if (startPlainDateTimeMs >= lastSegment.endPlainDateTimeMs) return "beginsAfterMontage";
  if (startPlainDateTimeMs >= firstSegment.startPlainDateTimeMs) return null;
  return endPlainDateTimeMs <= firstSegment.startPlainDateTimeMs ? "endsBeforeMontage" : "beginsBeforeMontage";
}

/**
 * The sentence that says what the montage leaves out of a recording, and why.
 *
 * @param hasPartCutByHand Whether somebody took a part of the recording out of the episodes by hand.
 */
export function formatMontageOmission(montageOmission: MontageOmission, hasPartCutByHand: boolean): string {
  const idleText = "Leerlauf (Stille oder ein gleichmäßiges Geräusch)";
  return MONTAGE_OMISSIONS[montageOmission](hasPartCutByHand ? `${idleText} oder von Hand herausgenommen` : idleText);
}

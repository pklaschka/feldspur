/**
 * What the sidebar of a contradiction offers to choose from, worked out of the file's time evidence: the pieces that
 * name different times, what each would do to the file's place, and what probably causes the contradiction. Pure
 * values; the sentences are written where they are shown (`ConflictInspector`).
 */
import type { EvidenceKind } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import type { DeviceView, SourceView } from "../../../../../shared/api/index.ts";

/** One piece of time evidence the researcher may let apply: a choice under “Welche Uhrzeit gilt?”. */
export interface ConflictChoice {
  evidenceId: string;
  evidenceKind: EvidenceKind;
  /** Where the file would begin if this piece applied. */
  startPlainDateTimeMs: number;
  /** How precise the place would be (±). */
  uncertaintyMs: number;
  /** How far the file would move from where it is now; 0 for the piece its place is based on. */
  moveMs: number;
  /** Whether the file's place rests on this piece now (or did, before a decision confirmed it). */
  isCurrent: boolean;
}

/** The probable cause of a contradiction, with what its sentence needs. */
export type LikelyCause =
  | {
      kind: "stampIsEnd";
      /** The start the other piece names, the length, and the time the metadata name (start plus length). */
      startPlainDateTimeMs: number;
      durationMs: number;
      endPlainDateTimeMs: number;
    }
  | { kind: Exclude<LikelyCauseKind, "stampIsEnd"> };

/** How far a difference may miss the length of the recording and still count as “exactly its length”. */
const LENGTH_MATCH_TOLERANCE_MS = toMilliseconds({ seconds: 2 });

/**
 * What probably causes a contradiction, each kind with whether a button can fix it for the whole device.
 */
const LIKELY_CAUSE_KINDS = {
  /** The metadata name the end of the recording: the difference is exactly its length. Fix: read them as the end. */
  stampIsEnd: { hasFix: true },
  /** In the device's other reading (UTC or local time) the two fit. Fix: switch the reading. */
  utc: { hasFix: true },
  /** An even shift of hours or quarter hours: time zone or daylight saving. Set with the device's clock. */
  hours: { hasFix: false },
  /** True time against a synced device clock. Set with the device's clock. */
  clock: { hasFix: false },
} as const satisfies Record<string, { hasFix: boolean }>;

/** A kind of probable cause: the keys of `LIKELY_CAUSE_KINDS`. */
type LikelyCauseKind = keyof typeof LIKELY_CAUSE_KINDS;

/**
 * The pieces of evidence that contradict each other, the one the place rests on first: for an open contradiction the
 * chosen piece and every piece in conflict with it; for a decided one the piece the decision named and those that
 * still disagree. Switched-off evidence and the decision itself (“Von dir geprüft”) are no choices.
 */
export function getConflictChoices(source: SourceView): ConflictChoice[] {
  const placementBasisId = source.decision?.placementBasisId ?? null;
  const choices: ConflictChoice[] = [];
  for (const evidence of source.evidence) {
    const { compare } = evidence;
    if (!compare || !evidence.enabled || evidence.evidenceKind === "checked") continue;
    const isCurrent = placementBasisId === null ? evidence.chosen : evidence.id === placementBasisId;
    if (!isCurrent && compare.verdict !== "conflict") continue;
    choices.push({
      evidenceId: evidence.id,
      evidenceKind: evidence.evidenceKind,
      startPlainDateTimeMs: compare.startPlainDateTimeMs,
      uncertaintyMs: compare.uncertaintyMs,
      moveMs: compare.differenceMs,
      isCurrent,
    });
  }
  return choices.toSorted((first, second) => Number(second.isCurrent) - Number(first.isCurrent));
}

/**
 * The probable cause of the contradiction between the choices, if the data show one: the time in the metadata is later
 * than that of another piece by exactly the recording's length (they name its end), or what the comparison of the
 * evidence itself found (`EvidenceComparison.cause`). Only claims what the numbers carry.
 *
 * @param device The file's device; a device that already reads its metadata as the end has no such cause to fix.
 * @returns `null` without a cause the data support.
 */
export function getLikelyCause(
  source: SourceView,
  choices: readonly ConflictChoice[],
  device: DeviceView | null,
): LikelyCause | null {
  const metadataChoice = choices.find((choice) => choice.evidenceKind === "metadata");
  // How the device's metadata are read now: as settled, or as detected while the setting is “auto”.
  const stampMeaning = device?.stampMeaning === "auto" ? device.detectedStampMeaning : device?.stampMeaning;
  if (metadataChoice && source.durationMs !== null && source.durationMs > 0 && stampMeaning !== "end") {
    const durationMs = source.durationMs;
    const earlierChoice = choices.find(
      (choice) =>
        choice !== metadataChoice &&
        Math.abs(metadataChoice.startPlainDateTimeMs - choice.startPlainDateTimeMs - durationMs) <=
          LENGTH_MATCH_TOLERANCE_MS,
    );
    if (earlierChoice)
      return {
        kind: "stampIsEnd",
        startPlainDateTimeMs: earlierChoice.startPlainDateTimeMs,
        durationMs,
        endPlainDateTimeMs: metadataChoice.startPlainDateTimeMs,
      };
  }
  for (const evidence of source.evidence) {
    const cause = evidence.compare?.verdict === "conflict" ? evidence.compare.cause : undefined;
    if (cause) return { kind: cause };
  }
  return null;
}

/** The largest distance between the starts the choices name: “Abstand 7:28 Min.”; 0 for fewer than two. */
export function getChoiceDistanceMs(choices: readonly ConflictChoice[]): number {
  const starts = choices.map((choice) => choice.startPlainDateTimeMs);
  return starts.length < 2 ? 0 : Math.max(...starts) - Math.min(...starts);
}

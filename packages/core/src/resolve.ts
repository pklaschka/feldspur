/**
 * Time resolution: compute the position of every source on the common timeline from
 * time evidence, device offsets and sync anchors.
 *
 * The computation is pure (no database, no file system) and is run from scratch on every change. For a field day with a
 * few hundred sources that is fast enough and saves any cache logic.
 *
 * Procedure:
 * 1. Fix devices with a known offset (reference clock, manual, stored anchor).
 * 2. Place each source from its best time evidence.
 * 3. Evaluate sync anchors: if one side is placed with certainty, this yields
 *    the offset of the other device, or (if the other source has no
 *    time of its own at all) directly its position. It thus “inherits” the precision.
 * 4. Repeat until nothing changes anymore (anchors can form chains).
 *
 * Belongs to “Abgleichen” (sync) and “Durchsehen” (review), but is needed wherever a position is asked for: the main
 * process builds a session's view from it (`apps/desktop/src/main/view/view.ts`) and checks changes
 * (`apps/desktop/src/main/session/edits.ts`); `packages/media` uses the result for episodes, anchor suggestions and the session
 * transcript. The input (`ResolveInput`) is loaded by `ProjectStore.loadResolveInput`
 * (`packages/core/src/db/store.ts`). The result is never stored.
 *
 * Words: “Lage” (position) = `Placement` (start and end of a source on the timeline), “sicher”/“prüfen” (certain/check)
 * = `PlacementStatus` "ok"/"check", “echte Zeit” (true time) = reference time (`clock: "reference"`), “Geräteuhr”
 * (device clock) = `clock: "device"`.
 */
import type {
  DiaryEntry,
  Device,
  EvidenceClock,
  EvidenceKind,
  FieldSession,
  Id,
  OffsetBasis,
  Source,
  SyncAnchor,
  TimeEvidence,
} from "./model.ts";
import { getDiaryEntryKind } from "./model.ts";
import { compareShortLabels } from "./reading-order.ts";
import {
  addDays,
  formatDuration,
  isDateUnknown,
  toPlainDateTime,
  convertPlainDateTimeMsToEpochMs,
  toMilliseconds,
  convertEpochMsToPlainDateTimeMs,
  type PlacedFileWithDateState,
  type PlainDateTimeMs,
} from "./time.ts";

/**
 * Status of a source in the UI: "ok" = certain, "check" = needs checking. "unplaced" (without position, “zuordnen”) is
 * not set by this file: sources without a position are missing from `placements`, `apps/desktop/src/main/view/view.ts` adds
 * the status.
 */
export type PlacementStatus = "ok" | "check" | "unplaced";

/** A device's clock as time resolution assumes it in the end (stored or computed offset). */
export interface DeviceClock {
  deviceId: Id;
  /** Device clock minus reference clock; null = unknown (then assumed to be 0). */
  offsetMs: number | null;
  /** ± uncertainty of the offset. */
  uncertaintyMs: number;
  /** "spoken": from an announced time of day in a recording of the device (only computed, never stored). */
  basis: OffsetBasis | "spoken";
  /** For basis "anchor": from which anchor and which evidence it was computed. */
  viaAnchorId?: Id;
  viaEvidenceId?: Id;
}

/** What a position is based on; shown in the UI as the reason next to the source. */
export interface PlacementBasis {
  /**
   * "follows": follow-up recording, begins at the end of the previous file; "mainImage": further image of a page or a
   * photo stack.
   */
  kind: EvidenceKind | "diary" | "follows" | "mainImage";
  /** The time evidence used; missing for "diary", "follows" and "mainImage". */
  evidenceId?: Id;
  /** Human-readable origin, e.g. the evidence's `detail` or “Folgeaufnahme von A-01”. */
  detail: string;
  /** Why exactly this evidence applies, in German (only for positions from time evidence). */
  reason?: string;
}

/**
 * How a piece of time evidence relates to the position used.
 * - "chosen": the evidence used
 * - "agrees": fits within the uncertainties
 * - "rounding": just above, typical for rounding (file name only exact to the minute); not a contradiction
 * - "unsynced": true time against a device clock whose offset is still unknown; expected, not a contradiction
 * - "conflict": real contradiction, the position must be checked
 */
export type EvidenceVerdict = "chosen" | "agrees" | "rounding" | "unsynced" | "conflict";
/** Severity of a contradiction: "clear" under five minutes, "strong" from five minutes. */
export type ConflictSeverity = "clear" | "strong";
/**
 * Presumed cause of a contradiction (only a hint, never corrected automatically):
 * "utc" = in the device's other reading (UTC/local time) both fit; "hours" = an even shift of
 * hours or quarter hours (time zone, daylight saving?); "clock" = true time against a synced device clock.
 */
export type ConflictCause = "utc" | "hours" | "clock";

/** A piece of time evidence compared with the position used: one row of the evidence list in the inspector. */
export interface EvidenceComparison {
  evidenceId: Id;
  evidenceKind: EvidenceKind;
  /** Start of the source if this evidence applied (`PlainDateTimeMs`, device clock corrected). */
  startPlainDateTimeMs: PlainDateTimeMs;
  uncertaintyMs: number;
  /** Date and time the evidence states for position `atMediaMs` (for a device clock: as the device showed it). */
  evidencePlainDateTimeMs: PlainDateTimeMs;
  /** Converted from a timestamp marked as UTC into the date and time at the session's place. */
  convertedFromUTC: boolean;
  /** Applied device clock correction (−offset); 0 for true time. */
  correctionMs: number;
  /** `startPlainDateTimeMs` minus the start of the position used. */
  differenceMs: number;
  /** This far the two may differ without it standing out. */
  allowedMs: number;
  verdict: EvidenceVerdict;
  severity?: ConflictSeverity;
  cause?: ConflictCause;
  /** For cause "utc": the evidence that fits in the other reading. */
  utcEvidenceId?: Id;
  enabled: boolean;
}

/**
 * State of a source's contradictions. "decided": deliberately decided (“geprüft” evidence); "stale": since the decision
 * a contradicting piece of evidence was added or has moved, the source needs checking (“prüfen”) again.
 */
export type ConflictState = "none" | "open" | "decided" | "stale";

/** Summary of a source's contradictions for status and notes. */
export interface ConflictSummary {
  state: ConflictState;
  /** Most severe contradiction (open or decided); null without contradiction. */
  severity: ConflictSeverity | null;
  /** Largest offset, with sign. */
  worstDifferenceMs: number;
  count: number;
  /** For "stale": what has changed since the decision (`decidedDifferenceMs` null = new evidence). */
  staleBecause: { evidenceId: Id; decidedDifferenceMs: number | null; currentDifferenceMs: number }[];
}

/**
 * Position of a source on the timeline (`PlainDateTimeMs`, device clock already corrected) with reason, status and
 * comparison of all evidence. `apps/desktop/src/main/view/view-sources.ts` builds the source's view for the UI
 * (`SourceView`) from it.
 */
export interface Placement {
  sourceId: Id;
  startPlainDateTimeMs: PlainDateTimeMs;
  /**
   * Only the time of day is known: the place rests on evidence whose date is unknown (`TimeEvidence.isDateUnknown`),
   * and the session's date was not set by hand. Such a file does not say what day the session was.
   */
  isDateUnknown: boolean;
  /** Equal to `startPlainDateTimeMs` for photos; end of the lookback for diary pages. */
  endPlainDateTimeMs: PlainDateTimeMs;
  /** ± uncertainty of the position. */
  uncertaintyMs: number;
  basis: PlacementBasis;
  /**
   * Which clock the position's time comes from: "device" when it is what the device's clock showed, corrected by the
   * clock's offset, so that the position moves when the clock is synced again (also a confirmation that follows such
   * evidence, a follow-up recording or further image of a page that depends on such a file); "reference" when it is a
   * time that already is reference time (entered, announced, from an anchor with another device's file, a diary entry's
   * noted-at time).
   */
  clock: EvidenceClock;
  /** Applied device clock correction (−offset). */
  deviceCorrectionMs: number;
  status: PlacementStatus;
  /** Notes for the status column, in German. */
  notes: string[];
  /** Switched-on evidence that contradicts the chosen position. */
  conflicts: { evidenceId: Id; differenceMs: number; severity: ConflictSeverity }[];
  /**
   * All of the source's time evidence compared with the chosen position (including switched-off evidence), the one used
   * first.
   */
  comparison: EvidenceComparison[];
  conflict: ConflictSummary;
}

/**
 * Position of a diary entry: noted-at time and the lookback before it (`startPlainDateTimeMs` … `endPlainDateTimeMs`,
 * the latter = noted-at time).
 */
export interface DiaryEntryPlacement {
  diaryEntryId: Id;
  notedAtPlainDateTimeMs: PlainDateTimeMs;
  /** Start of the lookback. This is where the entry is placed in the session transcript. */
  startPlainDateTimeMs: PlainDateTimeMs;
  endPlainDateTimeMs: PlainDateTimeMs;
}

/** Everything a session's time resolution needs, unchanged from the project file. */
export interface ResolveInput {
  session: FieldSession;
  devices: Device[];
  sources: Source[];
  evidence: TimeEvidence[];
  anchors: SyncAnchor[];
  diaryEntries: DiaryEntry[];
}

/**
 * A context item: a source or a diary entry in the role “context”. It has no position but is listed in a fixed order
 * before the chronology. Computed, never stored (only the desired position is stored).
 */
export interface ContextItem {
  /** “entry:<id>” or “source:<id>”, stable; this is how diary entries refer to it. */
  key: string;
  diaryEntryId?: Id;
  sourceId?: Id;
  /** 1 … n in the order of the session transcript. */
  contextPosition: number;
  /** Noted-at time of a context entry as information; it places nothing. */
  notedAtPlainDateTimeMs: PlainDateTimeMs | null;
  /** Where the item would be if it came back into the chronology; null = then “ohne Uhrzeit” (without time of day). */
  wouldStartPlainDateTimeMs: PlainDateTimeMs | null;
  /** Dated entries that refer to the item, by noted-at time. */
  mentionedBy: { diaryEntryId: Id; notedAtPlainDateTimeMs: PlainDateTimeMs }[];
}

/** Result of a session's time resolution. Sources without a position are missing from `placements`. */
export interface ResolveResult {
  /** Context items in export order (empty if there are none). */
  context: ContextItem[];
  /** Per source (key: source id). Context sources are not included. */
  placements: Map<Id, Placement>;
  /** Per device (key: device id). */
  deviceClocks: Map<Id, DeviceClock>;
  /** Per dated diary entry of the chronology (key: entry id). */
  diaryEntryPlacements: Map<Id, DiaryEntryPlacement>;
  /** Evidence derived from anchors (not stored, only computed). */
  derivedEvidence: TimeEvidence[];
  /** Contradictions between anchors and already certain positions. */
  anchorConflicts: { anchorId: Id; differenceMs: number }[];
}

/** A piece of time evidence, converted into a possible start of the source. */
interface Candidate {
  evidence: TimeEvidence;
  /**
   * Date and time at the session's place according to the evidence (reading and time zone of the device clock applied,
   * offset not yet).
   */
  plainDateTimeMs: PlainDateTimeMs;
  /** Start of the source if this evidence applied (device clock offset subtracted). */
  startPlainDateTimeMs: number;
  uncertaintyMs: number;
  correctionMs: number;
  /** True time or device clock with a known offset. Only such positions are “certain” without confirmation. */
  trusted: boolean;
  /** Which clock `startPlainDateTimeMs` follows (`Placement.clock`); a confirmation can follow the device clock. */
  clock: EvidenceClock;
}

/**
 * Where a context item is, for its order among those without a desired position: first the diary by scan, further
 * image, page and position, then photos and notes by short label, as in the notebook.
 */
interface ContextLocation {
  /** Which kind of context item it is; the groups follow each other as `CONTEXT_LOCATION_GROUPS` lists them. */
  group: ContextLocationGroup;
  /** Short label of the scan or file; null if it is unknown (sorts last in its group). */
  label: string | null;
  /** Short label of the further image of a page the frame is on; empty on the main file. */
  furtherImageLabel: string;
  scanPageIndex: number;
  y: number;
  x: number;
}

const NO_CONFLICT: ConflictSummary = {
  state: "none",
  severity: null,
  worstDifferenceMs: 0,
  count: 0,
  staleBecause: [],
};

/**
 * Build the key of a context item as it appears in `DiaryEntry.contextRefs`. A diary entry's key keeps the prefix
 * “entry:” from before diary entries were called so in the code: the keys are stored in project files, renaming the
 * prefix would need a migration of `diary_entries.context_refs` for no gain.
 */
export const contextKey = {
  diaryEntry: (id: Id) => `entry:${id}`,
  source: (id: Id) => `source:${id}`,
};

/** Start of the id of evidence that an anchor yields (`getAnchorEvidenceId`); stored evidence has other ids. */
const ANCHOR_EVIDENCE_ID_PREFIX = "anchor:";

/** From this uncertainty on a position no longer counts as “certain”. */
export const OK_UNCERTAINTY_MS = toMilliseconds({ seconds: 2 });
/** Evidence may differ by its uncertainties plus this tolerance without counting as a contradiction. */
const CONFLICT_TOLERANCE_MS = toMilliseconds({ seconds: 1 });
/** Rounding: at most this much above the allowed offset … */
const ROUNDING_EXTRA_MS = toMilliseconds({ seconds: 5 });
/** … and never more than one minute in total. */
const ROUNDING_MAX_MS = toMilliseconds({ minutes: 1 });
/** From this offset on a contradiction is “strong” (like the episode boundary for silence). */
export const STRONG_CONFLICT_MS = toMilliseconds({ minutes: 5 });
const QUARTER_HOUR_MS = toMilliseconds({ minutes: 15 });
/** Uncertainty of a time read to the minute (half a minute either way): “nur Minute”. */
const MINUTE_ONLY_MS = toMilliseconds({ seconds: 30 });
/** An even shift by hours (wrong time zone, summer time) shows only in precise values … */
const HOURS_GRID_MAX_UNCERTAINTY_MS = toMilliseconds({ minutes: 2 });
/** … and between half an hour and the widest gap between time zones. */
const HOURS_SHIFT_MIN_MS = toMilliseconds({ minutes: 30 });
const HOURS_SHIFT_MAX_MS = toMilliseconds({ hours: 14 });

/** Kind of evidence as a word for the reason (`formatChoiceReason`). */
const EVIDENCE_KIND_SENTENCE: Record<EvidenceKind, string> = {
  metadata: "Metadaten",
  filename: "Dateiname",
  spoken: "angesagte Uhrzeit",
  anchor: "Anker",
  manual: "Handeingabe",
  checked: "Entscheidung",
};

/** Precedence of kinds for otherwise equally good evidence (smaller wins); last criterion in `pickBest`. */
const EVIDENCE_KIND_RANK: Record<EvidenceKind, number> = {
  checked: 0,
  manual: 0,
  anchor: 1,
  metadata: 2,
  filename: 3,
  spoken: 4,
};

/** The groups of context items, in the order they follow each other; the value is the group's place in that order. */
const CONTEXT_LOCATION_GROUPS = {
  /** A diary entry with a frame on a scan: sorted by scan, further image, page and position. */
  framedDiaryEntry: 0,
  /** A file (photo, note), sorted by its short label. */
  file: 1,
  /** A diary entry without a scan: after everything with a location. */
  unframedDiaryEntry: 2,
} as const satisfies Record<string, number>;
type ContextLocationGroup = keyof typeof CONTEXT_LOCATION_GROUPS;

/**
 * A session's time resolution (procedure see file header). Pure: same input, same result, nothing is stored or changed.
 */
export function resolveTimeline(input: ResolveInput): ResolveResult {
  const { session } = input;
  const deviceById = new Map(input.devices.map((device) => [device.id, device]));
  const sourceById = new Map(input.sources.map((source) => [source.id, source]));
  const clocks = getInitialClocks(input.devices);
  const derived: TimeEvidence[] = [];
  const hasReference = input.devices.some((device) => device.isReference);

  // Diary entries depend only on the noted-at time, not on devices. Context entries and margin notes have no position.
  const diaryEntryPlacements = new Map<Id, DiaryEntryPlacement>();
  for (const diaryEntry of input.diaryEntries) {
    if (diaryEntry.notedAtPlainDateTimeMs === null || getDiaryEntryKind(diaryEntry) !== "timed") continue;
    const back = diaryEntry.lookbackMs ?? session.diaryLookbackMs;
    diaryEntryPlacements.set(diaryEntry.id, {
      diaryEntryId: diaryEntry.id,
      notedAtPlainDateTimeMs: diaryEntry.notedAtPlainDateTimeMs,
      startPlainDateTimeMs: diaryEntry.notedAtPlainDateTimeMs - back,
      endPlainDateTimeMs: diaryEntry.notedAtPlainDateTimeMs,
    });
  }

  const evidenceBySource = new Map<Id, TimeEvidence[]>();
  for (const evidenceItem of input.evidence) {
    const list = evidenceBySource.get(evidenceItem.sourceId) ?? [];
    list.push(evidenceItem);
    evidenceBySource.set(evidenceItem.sourceId, list);
  }

  let placements = new Map<Id, Placement>();
  let candidates = new Map<Id, Candidate[]>();
  const anchorConflicts: { anchorId: Id; differenceMs: number }[] = [];

  // Step 2: place all sources (except diary pages) again with the current clocks.
  const placeAll = () => {
    placements = new Map();
    candidates = new Map();
    for (const source of input.sources) {
      if (source.sourceKind === "diary") continue;
      const device = source.deviceId ? deviceById.get(source.deviceId) : undefined;
      const clock = source.deviceId ? clocks.get(source.deviceId) : undefined;
      const evidence = [
        ...(evidenceBySource.get(source.id) ?? []),
        ...derived.filter((derivedEvidence) => derivedEvidence.sourceId === source.id),
      ];
      const all = getCandidates(evidence, device, clock, session.timeZone, true);
      const enabledCandidates = all.filter((conflict) => conflict.evidence.enabled);
      candidates.set(source.id, enabledCandidates);
      const best = pickBest(enabledCandidates);
      if (!best) continue;
      const comparison = compareEvidence(best, all, device, clock, session.timeZone);
      const conflict = summarizeConflicts(best, comparison);
      const conflicts = comparison
        .filter((evidenceComparison) => evidenceComparison.enabled && evidenceComparison.verdict === "conflict")
        .map((evidenceComparison) => ({
          evidenceId: evidenceComparison.evidenceId,
          differenceMs: evidenceComparison.differenceMs,
          severity: evidenceComparison.severity!,
        }));
      const notes: string[] = [];
      if (!best.trusted) notes.push(hasReference ? "Uhr weicht ab?" : "Keine Referenzuhr gewählt");
      if (best.uncertaintyMs >= MINUTE_ONLY_MS && best.uncertaintyMs < toMilliseconds({ minutes: 1 }))
        notes.push("nur Minute");
      else if (best.uncertaintyMs > OK_UNCERTAINTY_MS) notes.push(`± ${formatDuration(best.uncertaintyMs)}`);
      for (const conflictItem of conflicts)
        notes.push(`Widerspruch ${formatDuration(conflictItem.differenceMs, { sign: true })}`);
      if (conflict.state === "stale") notes.unshift("Entscheidung neu prüfen");
      // Checked means: the researcher has seen the position and found it correct. Notes stay.
      const checked = best.evidence.evidenceKind === "checked";
      if (checked) notes.unshift("geprüft");
      const ok =
        (checked && conflict.state !== "stale") ||
        (best.trusted && best.uncertaintyMs <= OK_UNCERTAINTY_MS && conflicts.length === 0);
      placements.set(source.id, {
        sourceId: source.id,
        startPlainDateTimeMs: best.startPlainDateTimeMs,
        isDateUnknown: best.evidence.isDateUnknown && session.isDateFollowingMaterial,
        endPlainDateTimeMs: best.startPlainDateTimeMs + (source.durationMs ?? 0),
        uncertaintyMs: best.uncertaintyMs,
        basis: {
          kind: best.evidence.evidenceKind,
          evidenceId: best.evidence.id,
          detail: best.evidence.detail,
          reason: formatChoiceReason(best, enabledCandidates),
        },
        clock: best.clock,
        deviceCorrectionMs: best.correctionMs,
        status: ok ? "ok" : "check",
        notes,
        conflicts,
        comparison,
        conflict,
      });
    }
    applyFollowUpChain();
  };

  // Follow-up recordings: start = end of the previous file. Own manual entries and confirmations take precedence; an
  // announced time only where it is the better evidence (`isChainBetterThanSpoken`).
  const chainTrusted = new Set<Id>();
  const applyFollowUpChain = () => {
    chainTrusted.clear();
    const pending = input.sources.filter((source) => source.continuesSourceId && source.sourceKind !== "diary");
    for (let round = 0; round < pending.length; round++) {
      let changed = false;
      for (const source of pending) {
        const previous = placements.get(source.continuesSourceId!);
        const prevSrc = sourceById.get(source.continuesSourceId!);
        if (!previous || !prevSrc || prevSrc.durationMs === null) continue;
        const own = placements.get(source.id);
        if (own && (own.basis.kind === "manual" || own.basis.kind === "checked")) continue;
        if (own?.basis.kind === "spoken" && !isChainBetterThanSpoken(own, previous, prevSrc.id)) continue;
        if (
          own?.basis.kind === "follows" &&
          own.startPlainDateTimeMs === previous.endPlainDateTimeMs &&
          own.isDateUnknown === previous.isDateUnknown
        )
          continue;
        placements.set(source.id, {
          sourceId: source.id,
          startPlainDateTimeMs: previous.endPlainDateTimeMs,
          isDateUnknown: previous.isDateUnknown,
          endPlainDateTimeMs: previous.endPlainDateTimeMs + (source.durationMs ?? 0),
          uncertaintyMs: previous.uncertaintyMs,
          basis: { kind: "follows", detail: `Folgeaufnahme von ${prevSrc.label}` },
          clock: previous.clock,
          deviceCorrectionMs: previous.deviceCorrectionMs,
          status: previous.status,
          notes: previous.notes.filter(
            (note) => !note.startsWith("Widerspruch") && note !== "geprüft" && note !== "Entscheidung neu prüfen",
          ),
          conflicts: [],
          comparison: [],
          conflict: NO_CONFLICT,
        });
        if (getTrustedPlacement(prevSrc.id)) chainTrusted.add(source.id);
        changed = true;
      }
      if (!changed) break;
    }
  };

  /**
   * Whether a follow-up recording should rather begin at the end of the previous file than at its own announced time:
   * as with any two pieces of evidence (`pickBest`), the trustworthy one first (an announced time is true time; the
   * chain is trustworthy where the previous file is), then the more precise one; at equal precision the chain, as
   * announced times come last in `EVIDENCE_KIND_RANK`.
   */
  const isChainBetterThanSpoken = (spoken: Placement, previous: Placement, previousId: Id) =>
    getTrustedPlacement(previousId) !== undefined && previous.uncertaintyMs <= spoken.uncertaintyMs;

  // Position an anchor may rely on: its evidence is trustworthy (for follow-up recordings the previous file counts).
  const getTrustedPlacement = (sourceId: Id): Placement | undefined => {
    const placement = placements.get(sourceId);
    if (!placement) return undefined;
    if (placement.basis.kind === "follows") return chainTrusted.has(sourceId) ? placement : undefined;
    const candidate = candidates
      .get(sourceId)
      ?.find((sourceCandidate) => sourceCandidate.evidence.id === placement.basis.evidenceId);
    return candidate?.trusted ? placement : undefined;
  };

  // Announced times of day (“es ist zehn Uhr fünfzehn”) sync the device's clock
  // if the same recording also carries a time from the device clock. Of several the most precise one does, of equally
  // precise ones the one entered last, as for the place of the recording (`pickBest`).
  for (const unsyncedSource of input.sources) {
    const clock = unsyncedSource.deviceId ? clocks.get(unsyncedSource.deviceId) : undefined;
    if (!clock || clock.offsetMs !== null) continue;
    const enabledEvidence = (evidenceBySource.get(unsyncedSource.id) ?? []).filter((evidence) => evidence.enabled);
    const spoken = enabledEvidence
      .filter((evidence) => evidence.evidenceKind === "spoken" && evidence.clock === "reference")
      // The second order, among equally precise ones: the last entered first. Sorting keeps it, as `toSorted` is
      // stable.
      .toReversed()
      .toSorted((a, b) => a.uncertaintyMs - b.uncertaintyMs)[0];
    const device = deviceById.get(unsyncedSource.deviceId!);
    const deviceClockEvidence = findDeviceClockEvidence(enabledEvidence);
    if (!spoken || !deviceClockEvidence) continue;
    const deviceShows =
      getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, session.timeZone) + spoken.atMediaMs;
    clocks.set(clock.deviceId, {
      deviceId: clock.deviceId,
      offsetMs: getClockOffsetMs(
        deviceShows,
        spoken.plainDateTimeMs,
        spoken.isDateUnknown && session.isDateFollowingMaterial,
      ),
      uncertaintyMs: combineUncertainty(spoken.uncertaintyMs, deviceClockEvidence.uncertaintyMs),
      basis: "spoken",
      viaEvidenceId: deviceClockEvidence.id,
    });
  }

  // Where a clock derived via anchors comes from: the devices whose clock the known side of the anchor depended on
  // (also across several anchors). If one of these clocks changes, the derived one is recomputed (issue #228):
  // otherwise a photo would stay stuck at the old estimate of a camera that a second anchor has corrected in the
  // meantime.
  const before = new Map(clocks);
  const via = new Map<Id, Set<Id>>();
  /** Devices whose clock a source's position depends on (empty if its evidence states the true time of day). */
  const derivedFrom = new Map<Id, Set<Id>>();
  const getDependencies = (sourceId: Id, evidence: TimeEvidence | undefined): Set<Id> => {
    // Evidence derived from an anchor depends on whatever the other side of that anchor depended on.
    const fromAnchor = evidence ? derivedFrom.get(evidence.id) : undefined;
    if (fromAnchor)
      return new Set([...fromAnchor].flatMap((anchorDeviceId) => [anchorDeviceId, ...(via.get(anchorDeviceId) ?? [])]));
    const deviceId = sourceById.get(sourceId)?.deviceId;
    if (!deviceId || evidence?.clock === "reference") return new Set();
    return new Set([deviceId, ...(via.get(deviceId) ?? [])]);
  };
  const setClock = (deviceClock: DeviceClock, from: Set<Id>) => {
    clocks.set(deviceClock.deviceId, deviceClock);
    via.set(deviceClock.deviceId, from);
    for (const [id, deps] of via)
      if (id !== deviceClock.deviceId && deps.has(deviceClock.deviceId)) {
        clocks.set(id, before.get(id)!);
        via.delete(id);
      }
  };

  // Steps 3 and 4. The loop ends as soon as a round changes nothing; the upper limit is only a safeguard in case clocks
  // keep shifting each other.
  const maxRounds = 4 * (input.anchors.length + input.devices.length) + 4;
  for (let round = 0; round <= maxRounds; round++) {
    placeAll();
    let changed = false;
    anchorConflicts.length = 0;
    // Re-place after every changed clock: this round's positions still come from the old clock. Derived evidence, on
    // the other hand, is collected per round as before, otherwise each one would cost a whole round.
    anchors: for (const anchor of input.anchors) {
      if (!anchor.enabled || anchor.proposed) continue;
      for (const [known, other] of [
        [anchor.a, anchor.b],
        [anchor.b, anchor.a],
      ] as const) {
        const knownPlacement = getTrustedPlacement(known.sourceId);
        if (!knownPlacement) continue;
        const moment = knownPlacement.startPlainDateTimeMs + known.atMediaMs;
        const unc = combineUncertainty(anchor.uncertaintyMs, knownPlacement.uncertaintyMs);
        const otherSrc = sourceById.get(other.sourceId);
        if (!otherSrc) continue;
        const clock = otherSrc.deviceId ? clocks.get(otherSrc.deviceId) : undefined;
        const otherPlacement = getTrustedPlacement(other.sourceId);
        // If the other recording is placed only via an announced time of day of its device (exact to the minute),
        // the anchor applies: it connects two points to fractions of a second, the announcement does not.
        // A confirmation that follows evidence of the device clock (followBasis) also depends on this clock.
        const otherCands = candidates.get(other.sourceId) ?? [];
        const usedEv = otherPlacement
          ? otherCands.find((otherCandidate) => otherCandidate.evidence.id === otherPlacement.basis.evidenceId)
              ?.evidence
          : undefined;
        const followedId = usedEv?.evidenceKind === "checked" ? usedEv.decision?.placementBasisId : undefined;
        const onDeviceClock =
          usedEv?.clock === "device" ||
          (!!followedId &&
            otherCands.some(
              (otherCandidate) =>
                otherCandidate.evidence.id === followedId && otherCandidate.evidence.clock === "device",
            ));
        const viaSpokenClock = otherPlacement !== undefined && clock?.basis === "spoken" && onDeviceClock;
        const device = otherSrc.deviceId ? deviceById.get(otherSrc.deviceId) : undefined;
        const deviceClockEvidence = findDeviceClockEvidence(evidenceBySource.get(otherSrc.id) ?? []);
        // An offset entered by hand is an estimate in whole seconds. An anchor measures the same clock
        // precisely at one point and therefore takes precedence, provided the recording carries a time of this clock.
        // The
        // entry stays stored and applies again as soon as the anchor is removed.
        // If the known side itself depends on an estimated clock, the anchor only syncs (otherwise two
        // estimated clocks would push each other around).
        const knownSrc = sourceById.get(known.sourceId);
        const knownClock = knownSrc?.deviceId ? clocks.get(knownSrc.deviceId) : undefined;
        const knownEv = candidates
          .get(known.sourceId)
          ?.find((knownCandidate) => knownCandidate.evidence.id === knownPlacement.basis.evidenceId)?.evidence;
        const from = getDependencies(known.sourceId, knownEv);
        // A clock that depends on an estimated clock only via anchors is estimated as well.
        const knownOnManual =
          (knownEv?.clock !== "reference" && knownClock?.basis === "manual") ||
          [...from].some((deviceId) => clocks.get(deviceId)?.basis === "manual");
        // If the known side itself depends on the other device's clock, the anchor measures nothing new.
        const circular = !!otherSrc.deviceId && from.has(otherSrc.deviceId);
        const overManual = clock?.basis === "manual" && !!deviceClockEvidence && !knownOnManual && !circular;
        // An announced time is as rough as a typed offset, even where the recording itself is placed by a confirmation
        // and not by its clock: the anchor still measures the clock, for all other recordings of the device.
        const overSpoken = clock?.basis === "spoken" && !!deviceClockEvidence && !circular;
        const refines = viaSpokenClock || overManual || overSpoken;
        // If the other recording is placed via the evidence this very anchor derived, that is not a contradiction:
        // the evidence moves along with the known side below (#228, photo without its own time).
        const ownDerived =
          !deviceClockEvidence && otherPlacement?.basis.evidenceId === getAnchorEvidenceId(anchor.id, other.sourceId);
        if (otherPlacement && !refines && !ownDerived) {
          const diff = otherPlacement.startPlainDateTimeMs + other.atMediaMs - moment;
          if (
            Math.abs(diff) > combineUncertainty(unc, otherPlacement.uncertaintyMs) + CONFLICT_TOLERANCE_MS &&
            known === anchor.a
          ) {
            anchorConflicts.push({ anchorId: anchor.id, differenceMs: diff });
          }
          continue;
        }
        if (clock && (clock.offsetMs === null || refines) && deviceClockEvidence) {
          // Device clock showed at the moment of the anchor:
          const deviceShows =
            getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, session.timeZone) + other.atMediaMs;
          if (circular) continue;
          setClock(
            {
              deviceId: clock.deviceId,
              offsetMs: getClockOffsetMs(deviceShows, moment, knownPlacement.isDateUnknown),
              uncertaintyMs: combineUncertainty(unc, deviceClockEvidence.uncertaintyMs),
              basis: "anchor",
              viaAnchorId: anchor.id,
              viaEvidenceId: deviceClockEvidence.id,
            },
            from,
          );
          changed = true;
          break anchors;
        } else if (!deviceClockEvidence) {
          // Derived evidence for a recording without its own time; if the known side has moved in the meantime (its
          // clock was re-measured), it moves along.
          const id = getAnchorEvidenceId(anchor.id, other.sourceId);
          const existing = derived.find((derivedEvidence) => derivedEvidence.id === id);
          derivedFrom.set(id, from);
          if (existing) {
            if (
              existing.plainDateTimeMs === moment &&
              existing.uncertaintyMs === unc &&
              existing.isDateUnknown === knownPlacement.isDateUnknown
            )
              continue;
            existing.plainDateTimeMs = moment;
            existing.isDateUnknown = knownPlacement.isDateUnknown;
            existing.uncertaintyMs = unc;
            changed = true;
            continue;
          }
          derived.push({
            id,
            sourceId: other.sourceId,
            evidenceKind: "anchor",
            clock: "reference",
            atMediaMs: other.atMediaMs,
            plainDateTimeMs: moment,
            isDateUnknown: knownPlacement.isDateUnknown,
            epochMs: null,
            uncertaintyMs: unc,
            detail: `${getAnchorLabel(anchor.kind)} mit ${sourceById.get(known.sourceId)?.label ?? "?"}`,
            raw: "",
            enabled: true,
            decision: null,
          });
          // No restart of the round: new evidence changes no clock; the next round re-places with it.
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  // A contradicting anchor means: one of the two recordings is placed wrongly (often a follow-up recording at the wrong
  // position in the chain). Feldspur does not know which; both are therefore set to “prüfen” (check). A confirmation
  // stays.
  for (const anchorConflict of anchorConflicts) {
    const anchor = input.anchors.find((inputAnchor) => inputAnchor.id === anchorConflict.anchorId);
    if (!anchor) continue;
    for (const id of [anchor.a.sourceId, anchor.b.sourceId]) {
      const anchoredPlacement = placements.get(id);
      if (!anchoredPlacement || anchoredPlacement.basis.kind === "checked") continue;
      const note = `Anker widerspricht um ${formatDuration(Math.abs(anchorConflict.differenceMs))}`;
      placements.set(id, {
        ...anchoredPlacement,
        status: "check",
        notes: anchoredPlacement.notes.includes(note) ? anchoredPlacement.notes : [...anchoredPlacement.notes, note],
      });
    }
  }

  placeDiaryPages(input, diaryEntryPlacements, placements);
  // Further images are placed exactly where their main image is.
  for (const pageImage of input.sources) {
    if (!pageImage.mainImageId) continue;
    const mainPlacement = placements.get(pageImage.mainImageId);
    const mainImage = sourceById.get(pageImage.mainImageId);
    if (!mainPlacement || !mainImage) {
      placements.delete(pageImage.id);
      continue;
    }
    placements.set(pageImage.id, {
      ...mainPlacement,
      sourceId: pageImage.id,
      basis: { kind: "mainImage", detail: `Teil von ${mainImage.label}` },
      conflicts: [],
      comparison: [],
      conflict: NO_CONFLICT,
    });
  }

  // Context sources leave the timeline. Their position is only remembered as a way back; further images follow their
  // main image.
  const wouldStart = new Map<Id, PlainDateTimeMs>();
  for (const placedSource of input.sources) {
    const main = placedSource.mainImageId ? sourceById.get(placedSource.mainImageId) : placedSource;
    if (main?.role !== "context" || main.sourceKind === "diary") continue;
    const mainPlacement = placements.get(placedSource.id);
    if (mainPlacement && !placedSource.mainImageId) wouldStart.set(placedSource.id, mainPlacement.startPlainDateTimeMs);
    placements.delete(placedSource.id);
  }

  return {
    context: getContextItems(input, diaryEntryPlacements, wouldStart),
    placements,
    deviceClocks: clocks,
    diaryEntryPlacements,
    derivedEvidence: derived,
    anchorConflicts,
  };
}

/**
 * Whether a session's date still waits for its material, computed from everything that places its recordings
 * (`isDateUnknown`, `time.ts`): the value `FieldSession.isDateUnknown` has to have.
 */
export function isSessionDateUnknown(input: ResolveInput): boolean {
  // Costs a look at the whole session; a date set by hand needs none.
  return (
    input.session.isDateFollowingMaterial &&
    isDateUnknown(input.session, getPlacedFiles(input.sources, resolveTimeline(input)))
  );
}

/**
 * The files with their places, as the questions about the session's day ask for them (`isDateUnknown`,
 * `getPlainDateTimeRangeNearPoint`, `time.ts`).
 */
export function getPlacedFiles(
  sources: readonly Source[],
  { placements }: Pick<ResolveResult, "placements">,
): (PlacedFileWithDateState & { sourceId: Id })[] {
  return sources.map(({ id, sourceKind }) => {
    const placement = placements.get(id);
    return {
      sourceId: id,
      sourceKind,
      startPlainDateTimeMs: placement?.startPlainDateTimeMs ?? null,
      endPlainDateTimeMs: placement?.endPlainDateTimeMs ?? null,
      isDateUnknown: placement?.isDateUnknown ?? false,
    };
  });
}

/** Limit up to which an offset still counts as rounding. */
export function getRoundingLimit(allowedMs: number): number {
  return Math.min(ROUNDING_MAX_MS, Math.max(allowedMs + ROUNDING_EXTRA_MS, 2 * allowedMs));
}

/**
 * Classify the offset of a piece of evidence from the position used.
 * Rounding: at most 5 s above the allowed offset or up to twice it, never more than 60 s. That way neither a file name
 * exact to the minute that rounded the minute up interferes, nor a file name the camera only wrote when closing the
 * file.
 */
export function assessDeviation(
  differenceMs: number,
  allowedMs: number,
): { verdict: "agrees" | "rounding" | "conflict"; severity?: ConflictSeverity; hours?: boolean } {
  const absoluteDifferenceMs = Math.abs(differenceMs);
  if (absoluteDifferenceMs <= allowedMs) return { verdict: "agrees" };
  if (absoluteDifferenceMs <= getRoundingLimit(allowedMs)) return { verdict: "rounding" };
  const severity: ConflictSeverity = absoluteDifferenceMs >= STRONG_CONFLICT_MS ? "strong" : "clear";
  // An even shift only if the values are precise enough for a grid to stand out at all.
  const rest = absoluteDifferenceMs % QUARTER_HOUR_MS;
  const hours =
    allowedMs <= HOURS_GRID_MAX_UNCERTAINTY_MS &&
    absoluteDifferenceMs >= HOURS_SHIFT_MIN_MS &&
    absoluteDifferenceMs <= HOURS_SHIFT_MAX_MS &&
    Math.min(rest, QUARTER_HOUR_MS - rest) <= Math.max(allowedMs, MINUTE_ONLY_MS);
  return hours ? { verdict: "conflict", severity, hours } : { verdict: "conflict", severity };
}

/** Precision in words: “sekundengenau”, “nur Minute”, “auf 15 Minuten genau”. */
export function formatPrecision(uncertaintyMs: number): string {
  const uncertainty = Temporal.Duration.from({ milliseconds: Math.round(uncertaintyMs) });
  if (uncertainty.total("seconds") < 1.5) return "sekundengenau";
  if (uncertaintyMs === MINUTE_ONLY_MS) return "nur Minute";
  if (uncertainty.total("minutes") < 1) return `auf ${Math.round(uncertainty.total("seconds"))} Sekunden genau`;
  if (uncertainty.total("hours") < 1) {
    const minuteCount = Math.round(uncertainty.total("minutes"));
    return minuteCount === 1 ? "auf 1 Minute genau" : `auf ${minuteCount} Minuten genau`;
  }
  return `auf ${formatDuration(uncertaintyMs)} genau`;
}

/**
 * Independent errors (reading errors of two clocks, anchors) do not add up
 * linearly but as the root of the sum of squares.
 */
export function combineUncertainty(...parts: number[]): number {
  return Math.round(Math.sqrt(parts.reduce((sumOfSquares, part) => sumOfSquares + part * part, 0)));
}

/**
 * Date and time at the session's place according to the device clock: timestamps marked as UTC converted depending on
 * the device setting, local-time stamps from the device clock's time zone into the session's. A device clock that
 * showed a wrong day (`Device.dateShiftDays`) is moved to the right one; evidence that does not come from that clock is
 * left alone.
 */
export function getEffectivePlainDateTimeMs(
  evidence: TimeEvidence,
  device: Device | undefined,
  timeZone: string,
): PlainDateTimeMs {
  const correctionDays = evidence.clock === "device" ? (device?.dateShiftDays ?? 0) : 0;
  if (evidence.epochMs !== null && device?.timestampsAreUTC)
    return addDays(convertEpochMsToPlainDateTimeMs(evidence.epochMs, timeZone), correctionDays);
  if (evidence.clock === "device" && device?.timeZone && device.timeZone !== timeZone)
    return addDays(
      convertEpochMsToPlainDateTimeMs(
        convertPlainDateTimeMsToEpochMs(evidence.plainDateTimeMs, device.timeZone),
        timeZone,
      ),
      correctionDays,
    );
  return addDays(evidence.plainDateTimeMs, correctionDays);
}

/**
 * The evidence of a file that says best what its device's clock showed: of its switched-on evidence from the device
 * clock the most precise, at equal precision by kind (`EVIDENCE_KIND_RANK`). Syncing a clock measures against it
 * (anchors, announced times, a time read off and entered by hand), and the view tells the UI what it says
 * (`getDeviceClockStartPlainDateTimeMs`), so that what the UI shows and what is stored come from the same evidence.
 *
 * @param evidence The file's evidence, switched on or off.
 * @returns `undefined` if the file carries no switched-on time of its device's clock.
 */
export function findDeviceClockEvidence(evidence: readonly TimeEvidence[]): TimeEvidence | undefined {
  return evidence
    .filter((evidenceItem) => evidenceItem.enabled && evidenceItem.clock === "device")
    .toSorted(
      (a, b) =>
        a.uncertaintyMs - b.uncertaintyMs || EVIDENCE_KIND_RANK[a.evidenceKind] - EVIDENCE_KIND_RANK[b.evidenceKind],
    )[0];
}

/**
 * How far the clock a piece of evidence was read off runs ahead of the reference clock (negative: behind). The file's
 * place corrects the evidence by it, and the view tells the UI, also where the place rests on something else.
 *
 * @param deviceClock The clock of the file's device (`ResolveResult.deviceClocks`); `undefined` without a device.
 * @returns 0 for evidence that states the true time already, and while the clock is not synced.
 */
export function getDeviceClockOffsetMs(evidence: TimeEvidence, deviceClock: DeviceClock | undefined): number {
  return evidence.clock === "device" ? (deviceClock?.offsetMs ?? 0) : 0;
}

/**
 * The id of the evidence an anchor yields for a recording without a time of its own. It is derived again each time and
 * never stored.
 *
 * @param sourceId The recording the evidence places.
 */
export function getAnchorEvidenceId(anchorId: Id, sourceId: Id): Id {
  return `${ANCHOR_EVIDENCE_ID_PREFIX}${anchorId}:${sourceId}`;
}

/** Whether a piece of evidence is one an anchor yields (`getAnchorEvidenceId`), and not a stored one. */
export function isAnchorEvidenceId(evidenceId: Id): boolean {
  return evidenceId.startsWith(ANCHOR_EVIDENCE_ID_PREFIX);
}

/**
 * By how much a device's clock is ahead: what it showed at a point, less the time that applied there.
 *
 * @param isDateUnknown Only the time of day that applied is known (`Placement.isDateUnknown`). Then the clock is taken
 *   to show the right day, or its offset would carry the days since into every file of the device.
 */
export function getClockOffsetMs(
  shownPlainDateTimeMs: PlainDateTimeMs,
  appliedPlainDateTimeMs: PlainDateTimeMs,
  isDateUnknown: boolean,
): number {
  if (!isDateUnknown) return shownPlainDateTimeMs - appliedPlainDateTimeMs;
  const { days } = toPlainDateTime(appliedPlainDateTimeMs).until(toPlainDateTime(shownPlainDateTimeMs), {
    smallestUnit: "day",
    roundingMode: "halfCeil",
  });
  return shownPlainDateTimeMs - addDays(appliedPlainDateTimeMs, days);
}

/**
 * Whether two offsets of a clock are the same but for whole days. That is how far the offset of a time typed while the
 * date was unknown (`getClockOffsetMs`) can be from the one it yields once the date is known.
 */
export function differsByWholeDaysOnly(offsetMs: number, otherOffsetMs: number): boolean {
  return Number.isInteger(Temporal.Duration.from({ milliseconds: offsetMs - otherOffsetMs }).total("days"));
}

/**
 * What the device's clock showed at the start of a file, by one piece of its evidence from that clock: reading and
 * time zone of the clock and its date correction applied, its offset not. Add a point in the file (`…MediaMs`) to get
 * what the clock showed there.
 */
export function getDeviceClockStartPlainDateTimeMs(
  deviceClockEvidence: TimeEvidence,
  device: Device | undefined,
  timeZone: string,
): PlainDateTimeMs {
  return getEffectivePlainDateTimeMs(deviceClockEvidence, device, timeZone) - deviceClockEvidence.atMediaMs;
}

/** The session's context items in export order: desired position, then location. */
export function getContextItems(
  input: ResolveInput,
  diaryEntryPlacements: Map<Id, DiaryEntryPlacement>,
  wouldStart: Map<Id, PlainDateTimeMs> = new Map(),
): ContextItem[] {
  type Raw = Omit<ContextItem, "contextPosition" | "mentionedBy"> & { order: number | null; location: ContextLocation };
  const raw: Raw[] = [];
  for (const source of input.sources) {
    if (source.role !== "context" || source.mainImageId || source.sourceKind === "diary") continue;
    const item = { key: contextKey.source(source.id), sourceId: source.id };
    raw.push({
      ...item,
      notedAtPlainDateTimeMs: null,
      wouldStartPlainDateTimeMs: wouldStart.get(source.id) ?? null,
      order: source.contextOrder,
      location: findContextLocation(input, item),
    });
  }
  for (const diaryEntry of input.diaryEntries) {
    if (getDiaryEntryKind(diaryEntry) !== "context") continue;
    const it = { key: contextKey.diaryEntry(diaryEntry.id), diaryEntryId: diaryEntry.id };
    raw.push({
      ...it,
      notedAtPlainDateTimeMs: diaryEntry.notedAtPlainDateTimeMs,
      wouldStartPlainDateTimeMs: diaryEntry.notedAtPlainDateTimeMs,
      order: diaryEntry.contextOrder,
      location: findContextLocation(input, it),
    });
  }
  raw.sort(
    (a, b) =>
      (a.order ?? Infinity) - (b.order ?? Infinity) ||
      compareContextLocations(a.location, b.location) ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
  const mentions = new Map<string, { diaryEntryId: Id; notedAtPlainDateTimeMs: PlainDateTimeMs }[]>();
  for (const diaryEntry of input.diaryEntries) {
    const diaryEntryPlacement = diaryEntryPlacements.get(diaryEntry.id);
    if (!diaryEntryPlacement) continue;
    for (const contextRef of new Set(diaryEntry.contextRefs))
      mentions.set(contextRef, [
        ...(mentions.get(contextRef) ?? []),
        { diaryEntryId: diaryEntry.id, notedAtPlainDateTimeMs: diaryEntryPlacement.notedAtPlainDateTimeMs },
      ]);
  }
  return raw.map(({ order: _o, location: _l, ...rest }, index) => ({
    ...rest,
    contextPosition: index + 1,
    mentionedBy: (mentions.get(rest.key) ?? []).toSorted((a, b) => a.notedAtPlainDateTimeMs - b.notedAtPlainDateTimeMs),
  }));
}

/** Step 1: clocks from the devices' stored details. */
function getInitialClocks(devices: Device[]): Map<Id, DeviceClock> {
  const clocks = new Map<Id, DeviceClock>();
  for (const device of devices) {
    if (device.isReference) {
      clocks.set(device.id, { deviceId: device.id, offsetMs: 0, uncertaintyMs: 0, basis: "reference" });
    } else if (device.offsetBasis === "manual" || device.offsetBasis === "anchor") {
      clocks.set(device.id, {
        deviceId: device.id,
        offsetMs: device.clockOffsetMs,
        uncertaintyMs: device.clockOffsetUncertaintyMs,
        basis: device.offsetBasis,
      });
    } else {
      clocks.set(device.id, { deviceId: device.id, offsetMs: null, uncertaintyMs: 0, basis: "unknown" });
    }
  }
  return clocks;
}

/** Convert a source's evidence into candidates; `withDisabled` includes switched-off ones for the comparison. */
function getCandidates(
  evidence: TimeEvidence[],
  device: Device | undefined,
  clock: DeviceClock | undefined,
  timeZone: string,
  withDisabled = false,
): Candidate[] {
  const candidates = evidence
    .filter((ev) => withDisabled || ev.enabled)
    .map((evidenceItem): Candidate => {
      const plainDateTimeMs = getEffectivePlainDateTimeMs(evidenceItem, device, timeZone);
      if (evidenceItem.clock === "reference") {
        return {
          evidence: evidenceItem,
          plainDateTimeMs,
          startPlainDateTimeMs: plainDateTimeMs - evidenceItem.atMediaMs,
          uncertaintyMs: evidenceItem.uncertaintyMs,
          correctionMs: 0,
          trusted: true,
          clock: "reference",
        };
      }
      const known = clock?.offsetMs != null;
      const offset = getDeviceClockOffsetMs(evidenceItem, clock);
      // If the offset was computed from exactly this evidence, its reading error cancels out.
      const offsetUnc =
        clock?.viaEvidenceId === evidenceItem.id
          ? Math.sqrt(Math.max(0, clock.uncertaintyMs ** 2 - evidenceItem.uncertaintyMs ** 2))
          : combineUncertainty(clock?.uncertaintyMs ?? 0, evidenceItem.uncertaintyMs);
      return {
        evidence: evidenceItem,
        plainDateTimeMs,
        startPlainDateTimeMs: plainDateTimeMs - evidenceItem.atMediaMs - offset,
        uncertaintyMs: Math.round(offsetUnc),
        correctionMs: -offset,
        trusted: known,
        clock: "device",
      };
    });
  return followBasis(candidates);
}

/**
 * A confirmation (“geprüft”, also a decided weighing) records which evidence the position follows. If this evidence
 * depends on the device clock, the confirmed position moves along when the clock is synced more precisely later (e.g.
 * via fine alignment): the evidence was confirmed, not a fixed time of day.
 */
function followBasis(candidates: Candidate[]): Candidate[] {
  return candidates.map((candidate) => {
    const decision = candidate.evidence.evidenceKind === "checked" ? candidate.evidence.decision : null;
    if (!decision?.placementBasisId) return candidate;
    const basis = candidates.find(
      (basisCandidate) =>
        basisCandidate.evidence.id === decision.placementBasisId &&
        basisCandidate.evidence.enabled &&
        basisCandidate.evidence.clock === "device",
    );
    if (!basis) return candidate;
    const seenDifferenceMs =
      decision.seen.find((seenEvidence) => seenEvidence.id === decision.placementBasisId)?.differenceMs ?? 0;
    return {
      ...candidate,
      startPlainDateTimeMs: basis.startPlainDateTimeMs - seenDifferenceMs,
      plainDateTimeMs: basis.startPlainDateTimeMs - seenDifferenceMs,
      uncertaintyMs: basis.uncertaintyMs,
      clock: "device",
    };
  });
}

/** Why exactly this evidence applies, as part of a sentence (“genaueste Angabe (sekundengenau statt nur Minute)”). */
function formatChoiceReason(best: Candidate, candidates: Candidate[]): string {
  if (best.evidence.evidenceKind === "checked")
    return best.evidence.decision
      ? `deine Entscheidung vom ${formatDate(best.evidence.decision.at)}`
      : "von dir geprüft";
  const others = candidates.filter((candidate) => candidate !== best);
  if (!others.length) return "einziger Zeitbeleg";
  if (best.evidence.evidenceKind === "manual") {
    const nextByHand = pickBest(others.filter((candidate) => candidate.evidence.evidenceKind === "manual"));
    if (!nextByHand) return "von Hand eingetragen, das geht vor gelesenen Zeiten";
    return best.uncertaintyMs < nextByHand.uncertaintyMs
      ? "genaueste von Hand eingetragene Zeit"
      : "zuletzt von Hand eingetragen, bei gleicher Genauigkeit";
  }
  const next = pickBest(others)!;
  if (best.trusted && !next.trusted) return "einzige Angabe, die nicht an einer unabgeglichenen Uhr hängt";
  if (best.uncertaintyMs < next.uncertaintyMs) {
    const [bestPrecision, nextPrecision] = [formatPrecision(best.uncertaintyMs), formatPrecision(next.uncertaintyMs)];
    return bestPrecision === nextPrecision
      ? `etwas genauer als ${EVIDENCE_KIND_SENTENCE[next.evidence.evidenceKind]}`
      : `genaueste Angabe (${bestPrecision} statt ${nextPrecision})`;
  }
  if (best.evidence.evidenceKind !== next.evidence.evidenceKind)
    return `bei gleicher Genauigkeit gehen ${EVIDENCE_KIND_SENTENCE[best.evidence.evidenceKind]} vor ${EVIDENCE_KIND_SENTENCE[next.evidence.evidenceKind]}`;
  return best.evidence.evidenceKind === "spoken"
    ? "zuletzt eingetragen, bei gleicher Genauigkeit"
    : "erste von gleich guten Angaben";
}

/**
 * Choose the evidence that applies: confirmed, then by hand, then trustworthy before unsynced, then the most precise,
 * finally by kind (`EVIDENCE_KIND_RANK`). Of several times entered by hand (typed or announced) that are equally
 * precise, the one entered last applies: whoever enters another one corrects the one before.
 *
 * @param candidates In the order the evidence was entered (`ProjectStore.listEvidence`).
 */
function pickBest(candidates: Candidate[]): Candidate | undefined {
  return candidates.toSorted((candidateA, candidateB) => {
    // Confirmed before by hand: a new manual entry removes the confirmation (apps/desktop/src/main/session/edits.ts).
    for (const evidenceKind of ["checked", "manual"] as const)
      if ((candidateA.evidence.evidenceKind === evidenceKind) !== (candidateB.evidence.evidenceKind === evidenceKind))
        return candidateA.evidence.evidenceKind === evidenceKind ? -1 : 1;
    if (candidateA.trusted !== candidateB.trusted) return candidateA.trusted ? -1 : 1;
    if (candidateA.uncertaintyMs !== candidateB.uncertaintyMs)
      return candidateA.uncertaintyMs - candidateB.uncertaintyMs;
    if (candidateA.evidence.evidenceKind !== candidateB.evidence.evidenceKind)
      return (
        EVIDENCE_KIND_RANK[candidateA.evidence.evidenceKind] - EVIDENCE_KIND_RANK[candidateB.evidence.evidenceKind]
      );
    // Times read from the file keep their order.
    if (candidateA.evidence.evidenceKind !== "manual" && candidateA.evidence.evidenceKind !== "spoken") return 0;
    return candidates.indexOf(candidateB) - candidates.indexOf(candidateA);
  })[0];
}

/** UTC timestamp → day in the computer's time zone: “20.09.2026”. */
function formatDate(plainDateString: string) {
  let zoned: Temporal.ZonedDateTime;
  try {
    zoned = Temporal.Instant.from(plainDateString).toZonedDateTimeISO(Temporal.Now.timeZoneId());
  } catch {
    // No readable timestamp: better the raw text than aborting time resolution.
    return plainDateString;
  }
  return `${String(zoned.day).padStart(2, "0")}.${String(zoned.month).padStart(2, "0")}.${zoned.year}`;
}

/**
 * Compare every piece of evidence (including switched-off ones) with the one used.
 * If both come from the same device clock, the uncertainty of the clock offset cancels out: only the reading
 * uncertainty of the two pieces of evidence counts.
 */
function compareEvidence(
  best: Candidate,
  all: Candidate[],
  device: Device | undefined,
  clock: DeviceClock | undefined,
  timeZone: string,
): EvidenceComparison[] {
  const alt = device ? { ...device, timestampsAreUTC: !device.timestampsAreUTC } : undefined;
  // Start in the other reading UTC/local time; null if the evidence carries no UTC stamp.
  const getAlternativeStart = (candidate: Candidate) =>
    candidate.evidence.epochMs !== null && alt
      ? candidate.startPlainDateTimeMs +
        (getEffectivePlainDateTimeMs(candidate.evidence, alt, timeZone) - candidate.plainDateTimeMs)
      : null;
  const out = all.map((candidate): EvidenceComparison => {
    const base = {
      evidenceId: candidate.evidence.id,
      evidenceKind: candidate.evidence.evidenceKind,
      startPlainDateTimeMs: candidate.startPlainDateTimeMs,
      uncertaintyMs: candidate.uncertaintyMs,
      evidencePlainDateTimeMs: candidate.evidence.plainDateTimeMs,
      convertedFromUTC: candidate.evidence.epochMs !== null && !!device?.timestampsAreUTC,
      correctionMs: candidate.correctionMs,
      differenceMs: candidate.startPlainDateTimeMs - best.startPlainDateTimeMs,
      enabled: candidate.evidence.enabled,
    };
    if (candidate.evidence.id === best.evidence.id) return { ...base, allowedMs: 0, verdict: "chosen" };
    const sameClock = candidate.evidence.clock === "device" && best.evidence.clock === "device";
    const allowedMs =
      (sameClock
        ? combineUncertainty(candidate.evidence.uncertaintyMs, best.evidence.uncertaintyMs)
        : combineUncertainty(candidate.uncertaintyMs, best.uncertaintyMs)) + CONFLICT_TOLERANCE_MS;
    const assessment = assessDeviation(base.differenceMs, allowedMs);
    if (assessment.verdict !== "conflict") return { ...base, allowedMs, verdict: assessment.verdict };
    // True time against a clock with unknown offset: exactly what is to be expected.
    if (candidate.trusted !== best.trusted) return { ...base, allowedMs, verdict: "unsynced" };
    const comparison: EvidenceComparison = { ...base, allowedMs, verdict: "conflict", severity: assessment.severity! };
    const limit = getRoundingLimit(allowedMs);
    const cAlt = getAlternativeStart(candidate);
    const bAlt = getAlternativeStart(best);
    if (cAlt !== null && Math.abs(cAlt - best.startPlainDateTimeMs) <= limit)
      return { ...comparison, cause: "utc", utcEvidenceId: candidate.evidence.id };
    if (bAlt !== null && Math.abs(candidate.startPlainDateTimeMs - bAlt) <= limit)
      return { ...comparison, cause: "utc", utcEvidenceId: best.evidence.id };
    if (assessment.hours) return { ...comparison, cause: "hours" };
    const mixed = (candidate.evidence.clock === "reference") !== (best.evidence.clock === "reference");
    if (mixed && clock && clock.basis !== "unknown") return { ...comparison, cause: "clock" };
    return comparison;
  });
  return out.toSorted((a, b) => Number(b.verdict === "chosen") - Number(a.verdict === "chosen"));
}

/** Summarize contradictions and check a decision (“geprüft” evidence) against today's state. */
function summarizeConflicts(best: Candidate, comparison: EvidenceComparison[]): ConflictSummary {
  const live = comparison.filter((liveComparison) => liveComparison.enabled && liveComparison.verdict === "conflict");
  const checked = best.evidence.evidenceKind === "checked";
  const decision = checked ? best.evidence.decision : null;
  const staleBecause: ConflictSummary["staleBecause"] = [];
  if (decision) {
    for (const liveCandidate of live) {
      const seen = decision.seen.find((seenEvidence) => seenEvidence.id === liveCandidate.evidenceId);
      if (!seen)
        staleBecause.push({
          evidenceId: liveCandidate.evidenceId,
          decidedDifferenceMs: null,
          currentDifferenceMs: liveCandidate.differenceMs,
        });
      else if (Math.abs(seen.differenceMs - liveCandidate.differenceMs) > liveCandidate.allowedMs)
        staleBecause.push({
          evidenceId: liveCandidate.evidenceId,
          decidedDifferenceMs: seen.differenceMs,
          currentDifferenceMs: liveCandidate.differenceMs,
        });
    }
  }
  if (!live.length) return NO_CONFLICT;
  const worst = live.reduce((worstSoFar, liveComparison) =>
    Math.abs(liveComparison.differenceMs) > Math.abs(worstSoFar.differenceMs) ? liveComparison : worstSoFar,
  );
  return {
    state: staleBecause.length ? "stale" : checked ? "decided" : "open",
    severity: live.some((liveComparison) => liveComparison.severity === "strong") ? "strong" : "clear",
    worstDifferenceMs: worst.differenceMs,
    count: live.length,
    staleBecause,
  };
}

/** Diary pages (scans) have no time evidence of their own: they are placed where their dated entries were noted. */
function placeDiaryPages(
  input: ResolveInput,
  diaryEntryPlacements: Map<Id, DiaryEntryPlacement>,
  placements: Map<Id, Placement>,
): void {
  // Frames on further images of a page count for its main image.
  const mainImageIdBySourceId = new Map(input.sources.map((source) => [source.id, source.mainImageId ?? source.id]));
  for (const source of input.sources) {
    if (source.sourceKind !== "diary" || source.mainImageId) continue;
    // Context entries and margin notes do not fix a page and are not missing either: they do not belong in the
    // chronology on their own.
    const diaryEntries = input.diaryEntries.filter(
      (diaryEntry) =>
        getDiaryEntryKind(diaryEntry) === "timed" &&
        diaryEntry.frames.some((frame) => mainImageIdBySourceId.get(frame.sourceId) === source.id),
    );
    const placed = diaryEntries
      .map((diaryEntry) => diaryEntryPlacements.get(diaryEntry.id))
      .filter((diaryEntryPlacement): diaryEntryPlacement is DiaryEntryPlacement => !!diaryEntryPlacement);
    if (placed.length === 0) continue; // stays “zuordnen” (to be placed)
    const missing = diaryEntries.length - placed.length;
    placements.set(source.id, {
      sourceId: source.id,
      // Pages are placed where notes were taken; the lookback belongs to the individual entry.
      startPlainDateTimeMs: Math.min(
        ...placed.map((diaryEntryPlacement) => diaryEntryPlacement.notedAtPlainDateTimeMs),
      ),
      // Diary pages never say what day the session was (`RECORDINGS_RANGE_SOURCE_KINDS`, `time.ts`).
      isDateUnknown: false,
      endPlainDateTimeMs: Math.max(...placed.map((diaryEntryPlacement) => diaryEntryPlacement.notedAtPlainDateTimeMs)),
      uncertaintyMs: toMilliseconds({ minutes: 1 }),
      clock: "reference",
      basis: {
        kind: "diary",
        detail: placed.length === 1 ? "Notierzeit im Tagebuch" : `${placed.length} Notierzeiten im Tagebuch`,
      },
      deviceCorrectionMs: 0,
      status: missing ? "check" : "ok",
      notes: missing ? [`${missing} Eintrag ohne Uhrzeit`] : [],
      conflicts: [],
      comparison: [],
      conflict: NO_CONFLICT,
    });
  }
}

/** The location of a context item: its file, or the first frame of its entry. */
function findContextLocation(input: ResolveInput, item: { diaryEntryId?: Id; sourceId?: Id }): ContextLocation {
  const byId = new Map(input.sources.map((inputSource) => [inputSource.id, inputSource]));
  const withoutPlace = { furtherImageLabel: "", scanPageIndex: 0, y: 0, x: 0 };
  if (item.sourceId) return { group: "file", label: byId.get(item.sourceId)?.label ?? null, ...withoutPlace };
  const diaryEntry = input.diaryEntries.find((inputDiaryEntry) => inputDiaryEntry.id === item.diaryEntryId);
  const first = diaryEntry?.frames[0];
  if (!first) return { group: "unframedDiaryEntry", label: null, ...withoutPlace };
  const source = byId.get(first.sourceId);
  const main = source?.mainImageId ? byId.get(source.mainImageId) : source;
  return {
    group: "framedDiaryEntry",
    label: main?.label ?? null,
    furtherImageLabel: source?.mainImageId ? source.label : "",
    scanPageIndex: first.scanPageIndex ?? 0,
    y: first.y,
    x: first.x,
  };
}

/** Compares two context locations; short labels by their number (“T-99” before “T-100”, `compareShortLabels`). */
function compareContextLocations(a: ContextLocation, b: ContextLocation): number {
  const compareLabels = (labelA: string | null, labelB: string | null) =>
    labelA === null || labelB === null
      ? (labelA === null ? 1 : 0) - (labelB === null ? 1 : 0)
      : compareShortLabels(labelA, labelB);
  return (
    CONTEXT_LOCATION_GROUPS[a.group] - CONTEXT_LOCATION_GROUPS[b.group] ||
    compareLabels(a.label, b.label) ||
    compareShortLabels(a.furtherImageLabel, b.furtherImageLabel) ||
    a.scanPageIndex - b.scanPageIndex ||
    a.y - b.y ||
    a.x - b.x
  );
}

/** Kind of an anchor as a word for the `detail` of derived evidence. */
function getAnchorLabel(kind: SyncAnchor["kind"]): string {
  switch (kind) {
    case "sharp-sound":
    case "audio-correlation":
      return "Tonspur-Vergleich";
    case "manual":
      return "Anker";
  }
}

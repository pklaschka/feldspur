/**
 * Changes researchers make by hand: entering times of day, marking announced times, switching evidence off, setting
 * anchors. Without Electron, so it can be tested directly.
 *
 * Belongs to the “Abgleichen” (sync) step and to resolving conflicts: `ipc/sync.ts` registers these functions as undo
 * steps. The time helpers (`parsePlainTimeNear`, `getSessionTimeRange`) are also used by the diary (`diary.ts`, `ipc/review.ts`).
 * Almost all functions return the session id so the caller can build the new view (`handleSessionChange`).
 */
import {
  combineUncertainty,
  findDeviceClockEvidence,
  getDeviceClockStartPlainDateTimeMs,
  toPlainTimeString,
  formatDuration,
  VOLUME_MANUAL_RANGE_DB,
  createPlainDateTimeMs,
  resolveTimeline,
  type Decision,
  type Id,
  type ProjectStore,
  type VolumeSetting,
} from "@feldspur/core";
import { parseDigitsDurationMs } from "../shared/duration-digits.ts";
import { formatKindHolds, getKindName, formatKindVerb } from "../shared/conflict-text.ts";
import {
  PRECISION_MS,
  type AnchorInput,
  type DecideInput,
  type PageNumberingInput,
  type TimeEvidenceInput,
  type TimeOrigin,
} from "../shared/api.ts";
import { addDays, getNowIso, toPlainDateString, toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, input, missing, state } from "@feldspur/core/errors";

const E = defineErrors("main/edits", {
  plainTimeInvalid: input<{ given: string; format: string }>(),
  positionSeconds: input<{ given: string }>(),
  positionFormat: input<{ given: string }>(),
  fileWithoutDevice: state(),
  referenceHasNoOffset: state(),
  noDeviceTime: state(),
  diaryTimeFromNote: state(),
  positionPastEnd: input(),
  spokenTimeNeedsSound: state(),
  timeFromMainPage: state(),
  notOnTimeline: state(),
  placementChanged: state(),
  evidenceNotOfSource: missing(),
  noSources: input(),
  readEvidenceOnlyDisable: state(),
  anchorSameSource: input(),
  anchorOtherSession: state(),
  positionPastEndOf: input<{ label: string }>(),
  noSound: state<{ label: string }>(),
  noPages: input(),
  notDiaryPage: state<{ label: string }>(),
  pageNumber: input(),
  pagesOtherSessions: state(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type EditsErrors = ErrorsOf<typeof E>;

/** How the accompanying log names where a time of day entered by hand comes from. */
const TIME_ORIGIN_IN_LOG = {
  estimated: "geschätzt",
  read: "abgelesen",
  diary: "aus dem Tagebuch",
} as const satisfies Record<TimeOrigin, string>;

/**
 * Read a time of day as text, "10:15", "10:15:30" or "10.15", and check the ranges (hour 0–23, minute and second
 * 0–59). With `seconds: false`, seconds are not allowed.
 */
export function parsePlainTimeString(plainTimeString: string, options: { seconds?: boolean } = {}): Temporal.PlainTime {
  const seconds = options.seconds ?? true;
  const match = /^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/.exec(plainTimeString.trim());
  const format = seconds ? "hh:mm[:ss]" : "hh:mm";
  if (!match || (!seconds && match[3] !== undefined)) throw E.plainTimeInvalid({ given: plainTimeString, format });
  const [hour, minute, second] = [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)];
  if (hour > 23 || minute > 59 || second > 59) throw E.plainTimeInvalid({ given: plainTimeString, format });
  return Temporal.PlainTime.from({ hour, minute, second });
}

/** "10:15", "10:15:30", "10.15" → date and time at the session's place on the session's day (`PlainDateTimeMs`). */
export function parsePlainTimeStringOnDate(
  plainDateString: string,
  plainTimeString: string,
  options: { seconds?: boolean } = {},
): number {
  const plainTime = parsePlainTimeString(plainTimeString, options);
  const [year, month, day] = plainDateString.split("-").map(Number) as [number, number, number];
  return createPlainDateTimeMs(year, month, day, plainTime.hour, plainTime.minute, plainTime.second);
}

/** This far beyond the edge of the recordings, the neighbouring day is still a candidate (issue #152). */
const NEAR_DAY_MARGIN_MS = toMilliseconds({ hours: 3 });

/**
 * Assign a time of day without a date to the matching day: if a session runs past midnight, “00:02” usually means the
 * next day. Among the previous day, the session day and the next day, the day is chosen on which the time is closest to
 * `near` (a point or span of the recordings). Only days that `near` touches (with a three-hour margin) are candidates;
 * on a tie and without `near`, the session day is kept.
 */
export function parsePlainTimeStringNear(
  plainDateString: string,
  plainTimeString: string,
  near: { fromPlainDateTimeMs: number; toPlainDateTimeMs: number } | null,
  options: { seconds?: boolean } = {},
): number {
  const base = parsePlainTimeStringOnDate(plainDateString, plainTimeString, options);
  if (!near) return base;
  // Calendar days as "2026-09-14" compare in order as text.
  const firstDay = toPlainDateString(near.fromPlainDateTimeMs - NEAR_DAY_MARGIN_MS);
  const lastDay = toPlainDateString(near.toPlainDateTimeMs + NEAR_DAY_MARGIN_MS);
  const measureDistance = (candidatePlainDateTimeMs: number) =>
    candidatePlainDateTimeMs < near.fromPlainDateTimeMs
      ? near.fromPlainDateTimeMs - candidatePlainDateTimeMs
      : candidatePlainDateTimeMs > near.toPlainDateTimeMs
        ? candidatePlainDateTimeMs - near.toPlainDateTimeMs
        : 0;
  let best = base;
  for (const candidatePlainDateTimeMs of [addDays(base, -1), addDays(base, 1)]) {
    const candidateDay = toPlainDateString(candidatePlainDateTimeMs);
    if (candidateDay < firstDay || candidateDay > lastDay) continue;
    if (measureDistance(candidatePlainDateTimeMs) < measureDistance(best)) best = candidatePlainDateTimeMs;
  }
  return best;
}

/**
 * Span of a session's recordings (audio, video, photos) by their current position; diary pages do not count because
 * their position depends on times entered by hand. `null` as long as nothing is placed.
 */
export function getSessionTimeRange(
  store: ProjectStore,
  sessionId: Id,
): { fromPlainDateTimeMs: number; toPlainDateTimeMs: number } | null {
  const input = store.loadResolveInput(sessionId);
  const kinds = new Map(input.sources.map((x) => [x.id, x.kind]));
  let fromPlainDateTimeMs = Infinity;
  let toPlainDateTimeMs = -Infinity;
  for (const placement of resolveTimeline(input).placements.values()) {
    const kind = kinds.get(placement.sourceId);
    if (kind !== "audio" && kind !== "video" && kind !== "photo") continue;
    fromPlainDateTimeMs = Math.min(fromPlainDateTimeMs, placement.startPlainDateTimeMs);
    toPlainDateTimeMs = Math.max(toPlainDateTimeMs, placement.endPlainDateTimeMs);
  }
  return fromPlainDateTimeMs <= toPlainDateTimeMs ? { fromPlainDateTimeMs, toPlainDateTimeMs } : null;
}

/** Point in a recording: "3:20", "1:03:20", "320" (= 3:20), "45" (seconds), "12,5", empty = start. */
export function parseMediaPos(text: string): number {
  const normalized = text.trim().replace(",", ".");
  if (!normalized) return 0;
  const digits = parseDigitsDurationMs(normalized);
  if (digits === null) throw E.positionSeconds({ given: text });
  if (digits !== undefined) return digits;
  const match = /^(?:(\d+):)?(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(normalized);
  if (!match) throw E.positionFormat({ given: text });
  const parts = [match[1], match[2], match[3]].filter((x) => x !== undefined).map(Number);
  const seconds = parts.reduce((acc, p) => acc * 60 + p, 0);
  return Math.round(seconds * 1000);
}

/**
 * Derive the clock offset of the whole device from a time set by hand in one file: the device clock showed X at this
 * point, the real time was Y. All other files of the device follow.
 */
function syncDeviceClock(
  store: ProjectStore,
  sourceId: Id,
  atMediaMs: number,
  plainDateTimeMs: PlainDateTimeMs,
  uncertaintyMs: number,
): void {
  const source = store.getSource(sourceId);
  const device = source.deviceId ? store.getDevice(source.deviceId) : undefined;
  if (!device) throw E.fileWithoutDevice();
  if (device.isReference) throw E.referenceHasNoOffset();
  const timeZone = store.getSession(source.sessionId).timeZone;
  const deviceClockEvidence = findDeviceClockEvidence(
    store.listEvidence(source.sessionId).filter((e) => e.sourceId === sourceId),
  );
  if (!deviceClockEvidence) throw E.noDeviceTime();
  const deviceShows = getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, timeZone) + atMediaMs;
  store.updateDevice(device.id, {
    offsetBasis: "manual",
    clockOffsetMs: Math.round(deviceShows - plainDateTimeMs),
    clockOffsetUncertaintyMs: combineUncertainty(uncertaintyMs, deviceClockEvidence.uncertaintyMs),
  });
}

/** The words the evidence carries into the accompanying log: how the time was given, where from, and the note. */
function logDetailOfTime(input: TimeEvidenceInput, whereInMedia: string): string {
  const originWords = input.kind === "manual" && input.origin ? `, ${TIME_ORIGIN_IN_LOG[input.origin]}` : "";
  const howGiven = input.kind === "spoken" ? `Angesagt${whereInMedia}` : `Von Hand${whereInMedia}${originWords}`;
  return howGiven + (input.note ? `: ${input.note}` : "");
}

/** Create a time of day entered by hand or an announced time of day as time evidence. Returns the session id. */
export function addTimeEvidence(store: ProjectStore, input: TimeEvidenceInput): Id {
  const source = store.getSource(input.sourceId);
  if (source.kind === "diary") throw E.diaryTimeFromNote();
  const session = store.getSession(source.sessionId);
  const at = parseMediaPos(input.atMedia);
  if (source.durationMs !== null && at > source.durationMs) throw E.positionPastEnd();
  if (input.kind === "spoken" && source.kind !== "audio" && source.kind !== "video") {
    throw E.spokenTimeNeedsSound();
  }
  // Reference for the day: the point in the source by its current position, otherwise the session's recordings.
  const placed = resolveTimeline(store.loadResolveInput(session.id)).placements.get(source.id);
  const near = placed
    ? { fromPlainDateTimeMs: placed.startPlainDateTimeMs + at, toPlainDateTimeMs: placed.startPlainDateTimeMs + at }
    : getSessionTimeRange(store, session.id);
  const plainDateTimeMs = parsePlainTimeStringNear(session.date, input.plainTimeString, near);
  const where = at ? ` bei ${input.atMedia.trim()}` : "";
  const uncertaintyMs = PRECISION_MS[input.precision];
  if (input.syncDevice && input.kind === "manual")
    syncDeviceClock(store, source.id, at, plainDateTimeMs, uncertaintyMs);
  // A new time replaces an earlier confirmation: what was confirmed was the old position.
  if (input.kind === "manual") dropChecks(store, source.sessionId, source.id);
  store.addEvidence({
    sourceId: source.id,
    kind: input.kind,
    clock: "true",
    atMediaMs: at,
    plainDateTimeMs,
    uncertaintyMs,
    detail: logDetailOfTime(input, where),
    raw: input.plainTimeString.trim(),
  });
  return session.id;
}

/**
 * Remove confirmations of all sources of a device; the positions then follow the evidence again. Returns the session.
 */
export function clearDeviceChecks(store: ProjectStore, deviceId: Id): Id {
  const device = store.getDevice(deviceId);
  const own = new Set(
    store
      .listSources(device.sessionId)
      .filter((x) => x.deviceId === deviceId)
      .map((x) => x.id),
  );
  store.transaction(() => {
    for (const evidence of store.listEvidence(device.sessionId))
      if (evidence.kind === "checked" && own.has(evidence.sourceId)) store.deleteEvidence(evidence.id);
  });
  return device.sessionId;
}

/** Remove confirmations (“geprüft”, checked) of a source; at most one applies per source. */
function dropChecks(store: ProjectStore, sessionId: Id, sourceId: Id): void {
  for (const evidence of store.listEvidence(sessionId))
    if (evidence.sourceId === sourceId && evidence.kind === "checked") store.deleteEvidence(evidence.id);
}

/**
 * Confirm an uncertain position (“prüfen”, check) as it currently stands on the timeline. The position is recorded as
 * evidence of its own; deleting it withdraws the confirmation. `startPlainDateTimeMs` is the position the researcher saw. If it has
 * moved in the meantime, nothing is confirmed.
 */
export function confirmPlacement(store: ProjectStore, sourceId: Id, startPlainDateTimeMs: number): Id {
  return decidePlacement(store, {
    sourceId,
    evidenceId: null,
    expectedStartPlainDateTimeMs: startPlainDateTimeMs,
    reason: "",
  });
}

// Passed on for `ipc/sync.ts` (labels in the history).
export type { DecideInput };
export { formatKindHolds, getKindName };

/**
 * Deliberately decide which time applies when time evidence conflicts (or confirm an uncertain position). Creates
 * “geprüft” (checked) evidence at the start of the chosen evidence, with its precision, a readable sentence and the
 * state at the time of the decision. An earlier decision for the same source is replaced.
 */
export function decidePlacement(store: ProjectStore, input: DecideInput): Id {
  const source = store.getSource(input.sourceId);
  if (source.kind === "diary") throw E.diaryTimeFromNote();
  if (source.partOf) throw E.timeFromMainPage();
  const session = store.getSession(source.sessionId);
  const current = resolveTimeline(store.loadResolveInput(session.id)).placements.get(source.id);
  if (!current) throw E.notOnTimeline();
  if (current.startPlainDateTimeMs !== input.expectedStartPlainDateTimeMs) throw E.placementChanged();
  const chosen = input.evidenceId
    ? current.comparison.find((c) => c.evidenceId === input.evidenceId)
    : current.comparison.find((c) => c.verdict === "chosen");
  if (input.evidenceId && !chosen) throw E.evidenceNotOfSource();
  const startPlainDateTimeMs = chosen?.startPlainDateTimeMs ?? current.startPlainDateTimeMs;
  const uncertaintyMs = chosen?.uncertaintyMs ?? current.uncertaintyMs;
  // An earlier decision does not count as evidence of its own: the comparison is with what it displaced.
  const others = current.comparison.filter((c) => c.kind !== "checked" && c.enabled);
  const seen = others.map((c) => ({
    id: c.evidenceId,
    kind: c.kind,
    differenceMs: c.startPlainDateTimeMs - startPlainDateTimeMs,
  }));
  // The kind of the chosen evidence; for an earlier decision, that of the evidence it followed.
  const prior = current.basis.kind === "checked" ? store.getEvidence(current.basis.evidenceId!).decision : null;
  const basisKind = chosen?.kind === "checked" ? (prior?.basisKind ?? "checked") : (chosen?.kind ?? current.basis.kind);
  const basisId = chosen?.kind === "checked" ? (prior?.basisId ?? null) : (chosen?.evidenceId ?? null);
  const reason = input.reason.trim();
  const conflicting = new Set(
    current.comparison.filter((c) => c.verdict === "conflict" && c.enabled).map((c) => c.evidenceId),
  );
  // The sentence names the evidence that contradicts the chosen time (rounding stays out).
  const against = seen.filter((x) => x.id !== basisId && (conflicting.has(x.id) || Math.abs(x.differenceMs) > 60_000));
  const hasConflict = conflicting.size > 0 || current.conflict.state !== "none";
  const decision: Decision = { at: getNowIso(), basisId, basisKind, reason, seen };
  const sentence = hasConflict
    ? [
        `Entschieden: ${formatKindHolds(basisKind)} (${toPlainTimeString(startPlainDateTimeMs)}).`,
        ...against.map(
          (x) =>
            `${getKindName(x.kind)} ${formatKindVerb(x.kind, "weicht", "weichen")} ab (${formatDuration(x.differenceMs, { sign: true })}).`,
        ),
        reason ? `Begründung: ${reason}` : "",
      ]
        .filter(Boolean)
        .join(" ")
    : `Geprüft: Lage passt (vorher ${current.basis.detail || current.basis.kind})${reason ? `. Begründung: ${reason}` : ""}`;
  dropChecks(store, session.id, source.id);
  store.addEvidence({
    sourceId: source.id,
    kind: "checked",
    clock: "true",
    atMediaMs: 0,
    plainDateTimeMs: startPlainDateTimeMs,
    uncertaintyMs,
    detail: sentence,
    raw: toPlainTimeString(startPlainDateTimeMs),
    decision,
  });
  return session.id;
}

/**
 * The same decision for several sources (e.g. all files of a camera): for each source, the enabled evidence of kind
 * `kind` applies. Sources without such evidence remain unchanged. Returns the session id.
 */
export function decideMany(store: ProjectStore, input: { sourceIds: Id[]; kind: string; reason: string }): Id {
  let sessionId: Id | null = null;
  for (const id of input.sourceIds) {
    const source = store.getSource(id);
    sessionId = source.sessionId;
    const placement = resolveTimeline(store.loadResolveInput(source.sessionId)).placements.get(id);
    const comparison = placement?.comparison.find((c) => c.kind === input.kind && c.enabled);
    if (!placement || !comparison) continue;
    decidePlacement(store, {
      sourceId: id,
      evidenceId: comparison.evidenceId,
      expectedStartPlainDateTimeMs: placement.startPlainDateTimeMs,
      reason: input.reason,
    });
  }
  if (!sessionId) throw E.noSources();
  return sessionId;
}

/** Only evidence entered by hand may be deleted; evidence read from files can only be switched off. */
export function removeEvidence(store: ProjectStore, evidenceId: Id): Id {
  const evidence = store.getEvidence(evidenceId);
  if (evidence.kind !== "manual" && evidence.kind !== "spoken" && evidence.kind !== "checked")
    throw E.readEvidenceOnlyDisable();
  store.deleteEvidence(evidenceId);
  return store.getSource(evidence.sourceId).sessionId;
}

/** Switch time evidence on or off: switched-off evidence does not count for the position but stays visible. */
export function toggleEvidence(store: ProjectStore, evidenceId: Id, enabled: boolean): Id {
  const evidence = store.getEvidence(evidenceId);
  store.setEvidenceEnabled(evidenceId, enabled);
  return store.getSource(evidence.sourceId).sessionId;
}

/** “This point in A is the same moment as this point in B.” */
export function addManualAnchor(store: ProjectStore, input: AnchorInput): Id {
  if (input.aSourceId === input.bSourceId) throw E.anchorSameSource();
  const sourceA = store.getSource(input.aSourceId);
  const sourceB = store.getSource(input.bSourceId);
  if (sourceA.sessionId !== sourceB.sessionId) throw E.anchorOtherSession();
  for (const [source, position] of [
    [sourceA, input.aAt],
    [sourceB, input.bAt],
  ] as const) {
    if (source.kind === "diary") throw E.diaryTimeFromNote();
    const atMediaMs = parseMediaPos(position);
    if (source.durationMs !== null && atMediaMs > source.durationMs) throw E.positionPastEndOf({ label: source.label });
  }
  store.addAnchor({
    sessionId: sourceA.sessionId,
    kind: "manual",
    a: { sourceId: sourceA.id, atMediaMs: parseMediaPos(input.aAt) },
    b: { sourceId: sourceB.id, atMediaMs: parseMediaPos(input.bAt) },
    uncertaintyMs:
      input.uncertaintyMs !== undefined ? Math.max(1, Math.round(input.uncertaintyMs)) : PRECISION_MS[input.precision],
    note: input.note.trim(),
  });
  return sourceA.sessionId;
}

/**
 * Replace an anchor or suggestion with a finely adjusted one. If it was a suggestion, the remaining suggestions for the
 * same device are settled, as when accepting.
 */
export function replaceAnchor(store: ProjectStore, anchorId: Id, input: AnchorInput): Id {
  const old = store.getAnchor(anchorId);
  return store.transaction(() => {
    store.deleteAnchor(anchorId);
    const sessionId = addManualAnchor(store, input);
    if (old.proposed) {
      const device = store.getSource(old.b.sourceId).deviceId;
      for (const other of store.listAnchors(sessionId)) {
        if (other.proposed && device && store.getSource(other.b.sourceId).deviceId === device)
          store.deleteAnchor(other.id);
      }
    }
    return sessionId;
  });
}

/** A suggestion as weighed by the bulk acceptance. */
export interface ProposalPick {
  id: Id;
  /** null = source without a device; then the suggestion counts on its own. */
  deviceId: Id | null;
  confidence: number | null;
}

/**
 * Per device only the suggestion with the highest confidence; the others are settled with it. On a tie, the first one
 * named wins. Devices in the order of the input.
 */
export function pickBestPerDevice(proposals: ProposalPick[]): Id[] {
  const best = new Map<Id, ProposalPick>();
  for (const proposal of proposals) {
    const key = proposal.deviceId ?? proposal.id;
    const bestSoFar = best.get(key);
    if (!bestSoFar || (proposal.confidence ?? 0) > (bestSoFar.confidence ?? 0)) best.set(key, proposal);
  }
  return [...best.values()].map((p) => p.id);
}

/** Which of the named suggestions the bulk acceptance actually accepts (deleted ones drop out). */
export function findProposalsToConfirm(store: ProjectStore, sessionId: Id, anchorIds: Id[]): Id[] {
  const wanted = new Set(anchorIds);
  const pendingProposals = store.listAnchors(sessionId).filter((a) => a.proposed && wanted.has(a.id));
  return pickBestPerDevice(
    pendingProposals.map((a) => ({
      id: a.id,
      deviceId: store.getSource(a.b.sourceId).deviceId ?? null,
      confidence: a.confidence,
    })),
  );
}

/**
 * Accept several suggestions at once: per device the most confident one, after which all further suggestions for these
 * devices are settled. Returns the number of accepted suggestions.
 */
export function confirmAnchors(store: ProjectStore, sessionId: Id, anchorIds: Id[]): number {
  const picked = findProposalsToConfirm(store, sessionId, anchorIds);
  store.transaction(() => {
    const devices = new Set<Id>();
    for (const id of picked) {
      store.confirmAnchor(id);
      const device = store.getSource(store.getAnchor(id).b.sourceId).deviceId;
      if (device) devices.add(device);
    }
    for (const other of store.listAnchors(sessionId)) {
      const device = other.proposed ? store.getSource(other.b.sourceId).deviceId : null;
      if (device && devices.has(device)) store.deleteAnchor(other.id);
    }
  });
  return picked.length;
}

/** Set the volume setting of an audio or video source. */
export function setVolumeSetting(store: ProjectStore, sourceId: Id, volumeSetting: VolumeSetting): Id {
  const source = store.getSource(sourceId);
  if (source.kind !== "audio" && source.kind !== "video") throw E.noSound({ label: source.label });
  const [lo, hi] = VOLUME_MANUAL_RANGE_DB;
  store.updateSource(sourceId, {
    volumeMode: volumeSetting.mode,
    volumeManualGainDb: Math.round(Math.min(hi, Math.max(lo, volumeSetting.manualGainDb)) * 10) / 10,
    volumeCompress: volumeSetting.compress,
  });
  return source.sessionId;
}

/** Set the page numbering of diary scans; all in one step. */
export function setPageNumbering(store: ProjectStore, items: PageNumberingInput[]): Id {
  if (!items.length) throw E.noPages();
  let sessionId: Id | null = null;
  store.transaction(() => {
    for (const i of items) {
      const source = store.getSource(i.sourceId);
      if (source.kind !== "diary") throw E.notDiaryPage({ label: source.label });
      if (i.firstPage !== null && (!Number.isInteger(i.firstPage) || i.firstPage < 0 || i.firstPage > 99_999))
        throw E.pageNumber();
      if (sessionId && source.sessionId !== sessionId) throw E.pagesOtherSessions();
      sessionId = source.sessionId;
      store.updateSource(i.sourceId, { firstPage: i.firstPage, pageSpread: i.spread });
    }
  });
  return sessionId!;
}

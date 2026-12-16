/**
 * Changes researchers make by hand: entering times of day, marking announced times, switching evidence off, setting
 * volume and page numbers. Without Electron, so it can be tested directly.
 *
 * Belongs to the “Abgleichen” (sync) step and to resolving conflicts: `ipc/sync.ts` registers these functions as undo
 * steps. Reading typed times and positions lives in `typed-times.ts`.
 * Anchors set by hand and accepting suggestions live in `anchors.ts`.
 * Almost all functions return the session id so the caller can build the new view (`handleSessionChange`).
 */
import {
  combineUncertainty,
  findDeviceClockEvidence,
  getDeviceClockStartPlainDateTimeMs,
  toPlainTimeString,
  formatDuration,
  VOLUME_MANUAL_RANGE_DB,
  resolveTimeline,
  type Decision,
  type Placement,
  type Id,
  type ProjectStore,
  type VolumeSetting,
} from "@feldspur/core";
import { getPlacedFiles, parseMediaPos, parsePlainTimeStringNear } from "./typed-times.ts";
import { formatKindHolds, getKindName, formatKindVerb } from "../shared/conflict-text.ts";
import {
  PRECISION_MS,
  type DecideInput,
  type DecideManyInput,
  type PageNumberingInput,
  type TimeEvidenceInput,
  type TimeOrigin,
} from "../shared/api.ts";
import { getNowIso, getPlainDateTimeRangeNearPoint, toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, input, missing, state } from "@feldspur/core/errors";

const E = defineErrors("main/edits", {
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
    store.listEvidence(source.sessionId).filter((evidence) => evidence.sourceId === sourceId),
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
  const placedFiles = getPlacedFiles(store, session.id);
  const sourceStartPlainDateTimeMs =
    placedFiles.find((placedFile) => placedFile.sourceId === source.id)?.startPlainDateTimeMs ?? null;
  const near = getPlainDateTimeRangeNearPoint(
    sourceStartPlainDateTimeMs === null ? null : sourceStartPlainDateTimeMs + at,
    placedFiles,
  );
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
      .filter((source) => source.deviceId === deviceId)
      .map((source) => source.id),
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

/** Differences up to this size are rounding and stay out of the sentence of a decision. */
const ROUNDING_TOLERANCE_MS = toMilliseconds({ minutes: 1 });

/**
 * The readable sentence stored with a decision (German, it goes into the companion log): with a conflict, which
 * evidence holds and which contradicts it; without one, that the position was checked.
 */
function formatDecisionSentence(current: Placement, decision: Decision, startPlainDateTimeMs: PlainDateTimeMs): string {
  const { basisId, basisKind, reason, seen } = decision;
  const conflicting = new Set(
    current.comparison
      .filter((comparison) => comparison.verdict === "conflict" && comparison.enabled)
      .map((comparison) => comparison.evidenceId),
  );
  const hasConflict = conflicting.size > 0 || current.conflict.state !== "none";
  if (!hasConflict)
    return `Geprüft: Lage passt (vorher ${current.basis.detail || current.basis.kind})${reason ? `. Begründung: ${reason}` : ""}`;
  // The sentence names the evidence that contradicts the chosen time (rounding stays out).
  const against = seen.filter(
    (seenEvidence) =>
      seenEvidence.id !== basisId &&
      (conflicting.has(seenEvidence.id) || Math.abs(seenEvidence.differenceMs) > ROUNDING_TOLERANCE_MS),
  );
  return [
    `Entschieden: ${formatKindHolds(basisKind)} (${toPlainTimeString(startPlainDateTimeMs)}).`,
    ...against.map(
      (seenEvidence) =>
        `${getKindName(seenEvidence.kind)} ${formatKindVerb(seenEvidence.kind, "weicht", "weichen")} ab (${formatDuration(seenEvidence.differenceMs, { sign: true })}).`,
    ),
    reason ? `Begründung: ${reason}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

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
    ? current.comparison.find((comparison) => comparison.evidenceId === input.evidenceId)
    : current.comparison.find((comparison) => comparison.verdict === "chosen");
  if (input.evidenceId && !chosen) throw E.evidenceNotOfSource();
  const startPlainDateTimeMs = chosen?.startPlainDateTimeMs ?? current.startPlainDateTimeMs;
  const uncertaintyMs = chosen?.uncertaintyMs ?? current.uncertaintyMs;
  // An earlier decision does not count as evidence of its own: the comparison is with what it displaced.
  const others = current.comparison.filter((comparison) => comparison.kind !== "checked" && comparison.enabled);
  const seen = others.map((comparison) => ({
    id: comparison.evidenceId,
    kind: comparison.kind,
    differenceMs: comparison.startPlainDateTimeMs - startPlainDateTimeMs,
  }));
  // The kind of the chosen evidence; for an earlier decision, that of the evidence it followed.
  const prior = current.basis.kind === "checked" ? store.getEvidence(current.basis.evidenceId!).decision : null;
  const basisKind = chosen?.kind === "checked" ? (prior?.basisKind ?? "checked") : (chosen?.kind ?? current.basis.kind);
  const basisId = chosen?.kind === "checked" ? (prior?.basisId ?? null) : (chosen?.evidenceId ?? null);
  const reason = input.reason.trim();
  const decision: Decision = { at: getNowIso(), basisId, basisKind, reason, seen };
  const sentence = formatDecisionSentence(current, decision, startPlainDateTimeMs);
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
export function decideMany(store: ProjectStore, input: DecideManyInput): Id {
  let sessionId: Id | null = null;
  for (const id of input.sourceIds) {
    const source = store.getSource(id);
    sessionId = source.sessionId;
    const placement = resolveTimeline(store.loadResolveInput(source.sessionId)).placements.get(id);
    const comparison = placement?.comparison.find((candidate) => candidate.kind === input.kind && candidate.enabled);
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
    for (const item of items) {
      const source = store.getSource(item.sourceId);
      if (source.kind !== "diary") throw E.notDiaryPage({ label: source.label });
      if (
        item.firstPage !== null &&
        (!Number.isInteger(item.firstPage) || item.firstPage < 0 || item.firstPage > 99_999)
      )
        throw E.pageNumber();
      if (sessionId && source.sessionId !== sessionId) throw E.pagesOtherSessions();
      sessionId = source.sessionId;
      store.updateSource(item.sourceId, { firstPage: item.firstPage, pageSpread: item.spread });
    }
  });
  return sessionId!;
}

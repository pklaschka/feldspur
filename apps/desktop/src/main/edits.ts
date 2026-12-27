/**
 * Changes researchers make by hand: entering times of day, marking announced times, switching evidence off, setting
 * and volume. Without Electron, so it can be tested directly.
 *
 * `ipc/sync.ts` and `ipc/review.ts` register these functions as undo steps. Reading typed times and positions lives in
 * `typed-times.ts`, decisions on conflicts and confirmations in `decisions.ts`, anchors set by hand and accepting
 * suggestions in `anchors.ts`.
 * Almost all functions return the session id so the caller can build the new view (`handleSessionChange`).
 */
import { roundToDecimals } from "@feldspur/core/round";
import {
  combineUncertainty,
  findDeviceClockEvidence,
  getClockOffsetMs,
  getDeviceClockStartPlainDateTimeMs,
  VOLUME_MANUAL_RANGE_DB,
  type Id,
  type ProjectStore,
  type TimeEvidence,
  type VolumeSetting,
} from "@feldspur/core";
import { changeWithDateFromMaterial, toProjectSession } from "./material-date.ts";
import { getSessionPlacedFiles, parseMediaPosition, parsePlainTimeStringNear } from "./typed-times.ts";
import { dropChecks } from "./decisions.ts";
import { PRECISION_UNCERTAINTY_MS, type TimeEvidenceInput, type TimeOrigin } from "../shared/api.ts";
import { getPlainDateTimeRangeNearPoint } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, defineInputError, defineStateError } from "@feldspur/core/errors";

const E = defineErrors("main/edits", {
  fileWithoutDevice: defineStateError(),
  referenceHasNoOffset: defineStateError(),
  noDeviceTime: defineStateError(),
  diaryTimeFromNote: defineStateError(),
  positionPastEnd: defineInputError(),
  spokenTimeNeedsSound: defineStateError(),
  readEvidenceOnlyDisable: defineStateError(),
  noSound: defineStateError<{ label: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type EditsErrors = ErrorsOf<typeof E>;

/** How the accompanying log names where a time of day entered by hand comes from. */
const TIME_ORIGIN_IN_LOG = {
  estimated: "geschätzt",
  read: "abgelesen",
  diary: "aus dem Tagebuch",
} as const satisfies Record<TimeOrigin, string>;

/** Create a time of day entered by hand or an announced time of day as time evidence. Returns the session id. */
export function addTimeEvidence(store: ProjectStore, input: TimeEvidenceInput): Id {
  const source = store.getSource(input.sourceId);
  if (source.sourceKind === "diary") throw E.diaryTimeFromNote();
  const session = store.getSession(source.sessionId);
  const atMediaMs = parseMediaPosition(input.atMediaPosition);
  if (source.durationMs !== null && atMediaMs > source.durationMs) throw E.positionPastEnd();
  if (input.evidenceKind === "spoken" && source.sourceKind !== "audio" && source.sourceKind !== "video") {
    throw E.spokenTimeNeedsSound();
  }
  // Reference for the day: the point in the source by its current position, otherwise the session's recordings.
  const placedFiles = getSessionPlacedFiles(store, session.id);
  const sourceStartPlainDateTimeMs =
    placedFiles.find((placedFile) => placedFile.sourceId === source.id)?.startPlainDateTimeMs ?? null;
  const nearPlainDateTimeRange = getPlainDateTimeRangeNearPoint(
    sourceStartPlainDateTimeMs === null ? null : sourceStartPlainDateTimeMs + atMediaMs,
    placedFiles,
  );
  const plainDateTimeMs = parsePlainTimeStringNear(session.date, input.plainTimeString, nearPlainDateTimeRange);
  // A time of day names no day: while nobody knows the session's, that stays said (`material-date.ts`).
  const isDayOpen = toProjectSession(store, session).isDateAwaitingMaterial;
  const whereInMedia = atMediaMs ? ` bei ${input.atMediaPosition.trim()}` : "";
  const uncertaintyMs = PRECISION_UNCERTAINTY_MS[input.precision];
  if (input.syncDevice && input.evidenceKind === "manual")
    syncDeviceClock(store, source.id, atMediaMs, { plainDateTimeMs, isDayOpen, uncertaintyMs });
  // A new time replaces an earlier confirmation: what was confirmed was the old position.
  if (input.evidenceKind === "manual") dropChecks(store, source.sessionId, source.id);
  store.addEvidence({
    sourceId: source.id,
    evidenceKind: input.evidenceKind,
    clock: "reference",
    atMediaMs,
    plainDateTimeMs,
    isDayOpen,
    uncertaintyMs,
    detail: formatTimeEvidenceDetail(input, whereInMedia),
    raw: input.plainTimeString.trim(),
  });
  return session.id;
}

/** Only evidence entered by hand may be deleted; evidence read from files can only be switched off. */
export function removeEvidence(store: ProjectStore, evidenceId: Id): Id {
  const evidence = store.getEvidence(evidenceId);
  if (evidence.evidenceKind !== "manual" && evidence.evidenceKind !== "spoken" && evidence.evidenceKind !== "checked")
    throw E.readEvidenceOnlyDisable();
  store.deleteEvidence(evidenceId);
  return store.getSource(evidence.sourceId).sessionId;
}

/** Switch time evidence on or off: switched-off evidence does not count for the position but stays visible. */
export function toggleEvidence(store: ProjectStore, evidenceId: Id, enabled: boolean): Id {
  const { sessionId } = store.getSource(store.getEvidence(evidenceId).sourceId);
  // Switched on again, a file's own time can be the first to say what day it was.
  changeWithDateFromMaterial(store, sessionId, () => store.setEvidenceEnabled(evidenceId, enabled));
  return sessionId;
}

/** Set the volume setting of an audio or video source. */
export function setVolumeSetting(store: ProjectStore, sourceId: Id, volumeSetting: VolumeSetting): Id {
  const source = store.getSource(sourceId);
  if (source.sourceKind !== "audio" && source.sourceKind !== "video") throw E.noSound({ label: source.label });
  const [lowestGainDb, highestGainDb] = VOLUME_MANUAL_RANGE_DB;
  const volumeManualGainDb = Math.min(highestGainDb, Math.max(lowestGainDb, volumeSetting.volumeManualGainDb));
  store.updateSource(sourceId, {
    ...volumeSetting,
    // Stored to a tenth of a decibel; finer steps cannot be heard.
    volumeManualGainDb: roundToDecimals(volumeManualGainDb, 1),
  });
  return source.sessionId;
}

/**
 * Derive the clock offset of the whole device from a time set by hand in one file: the device clock showed X at this
 * point, the real time was Y. All other files of the device follow.
 */
function syncDeviceClock(
  store: ProjectStore,
  sourceId: Id,
  atMediaMs: number,
  { plainDateTimeMs, isDayOpen, uncertaintyMs }: Pick<TimeEvidence, "plainDateTimeMs" | "isDayOpen" | "uncertaintyMs">,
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
  const deviceClockPlainDateTimeMs =
    getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, timeZone) + atMediaMs;
  store.updateDevice(device.id, {
    offsetBasis: "manual",
    clockOffsetMs: Math.round(getClockOffsetMs(deviceClockPlainDateTimeMs, plainDateTimeMs, isDayOpen)),
    clockOffsetUncertaintyMs: combineUncertainty(uncertaintyMs, deviceClockEvidence.uncertaintyMs),
  });
}

/** The words the evidence carries into the accompanying log: how the time was given, where from, and the note. */
function formatTimeEvidenceDetail(input: TimeEvidenceInput, whereInMedia: string): string {
  const originWords = input.evidenceKind === "manual" && input.origin ? `, ${TIME_ORIGIN_IN_LOG[input.origin]}` : "";
  const howGiven =
    input.evidenceKind === "spoken" ? `Angesagt${whereInMedia}` : `Von Hand${whereInMedia}${originWords}`;
  return howGiven + (input.note ? `: ${input.note}` : "");
}

/**
 * Changes researchers make by hand: entering and deleting time evidence, marking announced times, switching evidence
 * off, setting and volume. Without Electron, so it can be tested directly.
 *
 * `ipc/sync.ts` and `ipc/review.ts` register these functions as undo steps. Reading typed times and positions lives in
 * `typed-times.ts`, decisions on conflicts and confirmations in `decisions.ts`, anchors set by hand and accepting
 * suggestions in `anchors.ts`.
 * Almost all functions return the session id so the caller can build the new view (`handleSessionChange`).
 */
import { roundToDecimals } from "@feldspur/core/round";
import {
  combineUncertainty,
  differsByWholeDaysOnly,
  findDeviceClockEvidence,
  getClockOffsetMs,
  getDeviceClockStartPlainDateTimeMs,
  VOLUME_MANUAL_RANGE_DB,
  type Device,
  type Id,
  type ProjectStore,
  type Source,
  type TimeEvidence,
  type VolumeSetting,
} from "@feldspur/core";
import { changeWithDateFromMaterial } from "../time-evidence/material-date.ts";
import { getSessionPlacedFiles, parseMediaPosition, parsePlainTimeStringNear } from "../time-evidence/typed-times.ts";
import { dropChecks } from "../time-evidence/decisions.ts";
import { PRECISION_UNCERTAINTY_MS, type TimeEvidenceInput, type TimeOrigin } from "../../shared/api.ts";
import { getPlainDateTimeRangeNearPoint } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, defineInputError, defineStateError } from "@feldspur/core/errors";

/** A time that applied at a point in a file, and how exactly it is known. */
type TimeInMedia = Pick<TimeEvidence, "atMediaMs" | "plainDateTimeMs" | "isDateUnknown" | "uncertaintyMs">;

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
  const { isDateUnknown } = session;
  const whereInMedia = atMediaMs ? ` bei ${input.atMediaPosition.trim()}` : "";
  const uncertaintyMs = PRECISION_UNCERTAINTY_MS[input.precision];
  if (input.syncDevice && input.evidenceKind === "manual")
    syncDeviceClock(store, source.id, { atMediaMs, plainDateTimeMs, isDateUnknown, uncertaintyMs });
  // A new time replaces an earlier confirmation: what was confirmed was the old position.
  if (input.evidenceKind === "manual") dropChecks(store, source.sessionId, source.id);
  store.addEvidence({
    sourceId: source.id,
    evidenceKind: input.evidenceKind,
    clock: "reference",
    atMediaMs,
    plainDateTimeMs,
    isDateUnknown,
    uncertaintyMs,
    detail: formatTimeEvidenceDetail(input, whereInMedia),
    raw: input.plainTimeString.trim(),
  });
  return session.id;
}

/**
 * Deletes a time evidence entered by hand or announced, or withdraws a confirmation; evidence read from files can only
 * be switched off. Nothing that rested on the time stays behind: a confirmation of the place it gave goes with it, and
 * a device's clock it had set (`findDeviceSyncedByTimeEvidence`) counts as not synced again. The file then lies by its
 * next best evidence, or has no time.
 */
export function removeEvidence(store: ProjectStore, evidenceId: Id): Id {
  const evidence = store.getEvidence(evidenceId);
  if (evidence.evidenceKind !== "manual" && evidence.evidenceKind !== "spoken" && evidence.evidenceKind !== "checked")
    throw E.readEvidenceOnlyDisable();
  const { sessionId } = store.getSource(evidence.sourceId);
  // Without the typed time, the file's own time can be the first to say what day it was.
  changeWithDateFromMaterial(store, sessionId, () => {
    const syncedDevice = findDeviceSyncedByTimeEvidence(store, evidence);
    if (syncedDevice)
      store.updateDevice(syncedDevice.id, { offsetBasis: "unknown", clockOffsetMs: 0, clockOffsetUncertaintyMs: 0 });
    for (const { id, decision } of store.listEvidence(sessionId))
      if (decision?.placementBasisId === evidenceId) store.deleteEvidence(id);
    store.deleteEvidence(evidenceId);
  });
  return sessionId;
}

/**
 * The device whose clock was set by this time (“Anker setzen” with a time seen in the picture, `syncDevice`) and rests
 * on it alone. The project file does not store the link, so it is recognised by the offset the time yields: a clock
 * that has been set another way since does not match. Where another time evidence by hand on a file of the device
 * yields the same offset, either of them may have set the clock, and the one that stays still bears it out.
 *
 * @returns `null` if deleting the time leaves every clock as it is.
 */
export function findDeviceSyncedByTimeEvidence(store: ProjectStore, evidence: TimeEvidence): Device | null {
  if (evidence.evidenceKind !== "manual") return null;
  const { deviceId, sessionId } = store.getSource(evidence.sourceId);
  const device = deviceId ? store.getDevice(deviceId) : null;
  if (device?.offsetBasis !== "manual" || !matchesDeviceClockOffset(store, device, evidence)) return null;
  const isBorneOutByOtherTime = store
    .listEvidence(sessionId)
    .some(
      (otherEvidence) =>
        otherEvidence.id !== evidence.id &&
        otherEvidence.evidenceKind === "manual" &&
        store.getSource(otherEvidence.sourceId).deviceId === device.id &&
        matchesDeviceClockOffset(store, device, otherEvidence),
    );
  return isBorneOutByOtherTime ? null : device;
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
function syncDeviceClock(store: ProjectStore, sourceId: Id, timeInMedia: TimeInMedia): void {
  const source = store.getSource(sourceId);
  const device = source.deviceId ? store.getDevice(source.deviceId) : undefined;
  if (!device) throw E.fileWithoutDevice();
  if (device.isReference) throw E.referenceHasNoOffset();
  const clockOffset = findClockOffsetFromTimeEvidence(store, source, device, timeInMedia);
  if (!clockOffset) throw E.noDeviceTime();
  store.updateDevice(device.id, { offsetBasis: "manual", ...clockOffset });
}

/**
 * How far the device's clock is off if the time applied at its point in the file, as the device stores it.
 *
 * @returns `null` if the file carries no time of its device's clock.
 */
function findClockOffsetFromTimeEvidence(
  store: ProjectStore,
  source: Source,
  device: Device,
  { atMediaMs, plainDateTimeMs, isDateUnknown, uncertaintyMs }: TimeInMedia,
): Pick<Device, "clockOffsetMs" | "clockOffsetUncertaintyMs"> | null {
  const { timeZone } = store.getSession(source.sessionId);
  const deviceClockEvidence = findDeviceClockEvidence(
    store.listEvidence(source.sessionId).filter((evidence) => evidence.sourceId === source.id),
  );
  if (!deviceClockEvidence) return null;
  const deviceClockPlainDateTimeMs =
    getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, timeZone) + atMediaMs;
  return {
    clockOffsetMs: Math.round(getClockOffsetMs(deviceClockPlainDateTimeMs, plainDateTimeMs, isDateUnknown)),
    clockOffsetUncertaintyMs: combineUncertainty(uncertaintyMs, deviceClockEvidence.uncertaintyMs),
  };
}

/** Whether syncing the device's clock by a time on one of its files gives the offset the device has. */
function matchesDeviceClockOffset(store: ProjectStore, device: Device, evidence: TimeEvidence): boolean {
  const clockOffsetFromTime = findClockOffsetFromTimeEvidence(
    store,
    store.getSource(evidence.sourceId),
    device,
    evidence,
  );
  if (clockOffsetFromTime?.clockOffsetUncertaintyMs !== device.clockOffsetUncertaintyMs) return false;
  // Whole days may lie between: a time evidence typed while the date was unknown has moved to the date of the material
  // since.
  return differsByWholeDaysOnly(clockOffsetFromTime.clockOffsetMs, device.clockOffsetMs);
}

/** The words the evidence carries into the accompanying log: how the time was given, where from, and the note. */
function formatTimeEvidenceDetail(input: TimeEvidenceInput, whereInMedia: string): string {
  const originWords = input.evidenceKind === "manual" && input.origin ? `, ${TIME_ORIGIN_IN_LOG[input.origin]}` : "";
  const howGiven =
    input.evidenceKind === "spoken" ? `Angesagt${whereInMedia}` : `Von Hand${whereInMedia}${originWords}`;
  return howGiven + (input.note ? `: ${input.note}` : "");
}

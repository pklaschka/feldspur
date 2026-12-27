/**
 * How a device's clock is read, as far as someone has to say it: how far it is off (typed by hand), that it stood on
 * a wrong day, and whether the creation time in its recordings means their start or their end. Called from
 * `ipc/sync.ts` (channels `device:set-offset`, `device:set-date-shift`, `device:set-stamp-meaning`). The clock's time
 * zone is set there directly.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ProjectStore, StampMeaning } from "@feldspur/core";
import { defineErrors, type ErrorsOf, defineInputError } from "@feldspur/core/errors";
import { reapplyStored } from "@feldspur/media";

const E = defineErrors("main/device-clock", {
  daysNotWhole: defineInputError<{ given: number }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DeviceClockErrors = ErrorsOf<typeof E>;

/** A century in days: more than any clock is off, and little enough that a date stays a date. */
const MAX_DATE_SHIFT_DAYS = 36_525;

/**
 * Say by how many days a device's clock stood on the wrong day; 0 takes the correction back. Everything the clock
 * shows moves by whole days, the times of day stay.
 *
 * @param correctionDays Real day minus the day the clock showed.
 * @returns The session id.
 * @throws `main/device-clock.daysNotWhole` if `correctionDays` is no whole number of at most a century.
 */
export function setDeviceDateShift(store: ProjectStore, deviceId: string, correctionDays: number): string {
  if (!Number.isInteger(correctionDays) || Math.abs(correctionDays) > MAX_DATE_SHIFT_DAYS)
    throw E.daysNotWhole({ given: correctionDays });
  return store.updateDevice(deviceId, { dateShiftDays: correctionDays }).sessionId;
}

/**
 * Say by hand how far a device's clock is off from the reference clock, or that this is not known.
 *
 * With an offset, the open suggestions for the device are settled, as when one of them is accepted: a new search
 * (“Vorschläge aus den Tonspuren suchen”) finds them again.
 *
 * @param offsetMs Positive for a clock that runs ahead, measured after the correction of its date; `null` = not known.
 * @param dateShiftDays With it, the correction of the clock's date is set as well (see `setDeviceDateShift`): the whole
 *   days of an offset typed as “1 T 0:12”, with the opposite sign. Left out, the correction stays as it is.
 * @returns The session id.
 * @throws `main/device-clock.daysNotWhole` before anything changes, if `dateShiftDays` is no whole number of at most a
 *   century.
 */
export function setDeviceOffsetByHand(
  store: ProjectStore,
  deviceId: string,
  offsetMs: number | null,
  dateShiftDays?: number,
): string {
  return store.transaction(() => {
    if (dateShiftDays !== undefined) setDeviceDateShift(store, deviceId, dateShiftDays);
    if (offsetMs === null)
      return store.updateDevice(deviceId, { offsetBasis: "unknown", clockOffsetMs: 0, isReference: false }).sessionId;
    const { sessionId } = store.updateDevice(deviceId, {
      offsetBasis: "manual",
      clockOffsetMs: Math.round(offsetMs),
      clockOffsetUncertaintyMs: toMilliseconds({ seconds: 1 }),
      isReference: false,
    });
    for (const anchor of store.listAnchors(sessionId))
      if (anchor.proposed && store.getSource(anchor.b.sourceId).deviceId === deviceId) store.deleteAnchor(anchor.id);
    return sessionId;
  });
}

/**
 * Settle what the creation time in a device's recordings means: their start, their end, or (“auto”) what file names
 * and overlaps suggest. The time evidence read from the recordings is built anew from the stored metadata, and the
 * setting holds for everything collected from the device later.
 *
 * @returns The session id.
 */
export function setDeviceStampMeaning(store: ProjectStore, deviceId: string, stampMeaning: StampMeaning): string {
  return store.transaction(() => {
    const { sessionId } = store.updateDevice(deviceId, { stampMeaning });
    reapplyStored(store, deviceId);
    return sessionId;
  });
}

/**
 * How a device's clock is read, as far as someone has to say it: that it stood on a wrong day, and whether the
 * creation time in its recordings means their start or their end. Called from `ipc/sync.ts` (channels
 * `device:set-date-shift`, `device:set-stamp-means`). The clock's offset and its time zone are set there directly.
 */
import type { ProjectStore, StampMeans } from "@feldspur/core";
import { defineErrors, type ErrorsOf, input } from "@feldspur/core/errors";
import { reapplyStored } from "@feldspur/media";

const E = defineErrors("main/device-clock", {
  daysNotWhole: input<{ given: number }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DeviceClockErrors = ErrorsOf<typeof E>;

/** A century in days: more than any clock is off, and little enough that a date stays a date. */
const MOST_DAYS = 36_525;

/**
 * Say by how many days a device's clock stood on the wrong day; 0 takes the correction back. Everything the clock
 * shows moves by whole days, the times of day stay.
 *
 * @param days Real day minus the day the clock showed.
 * @returns The session id.
 * @throws `main/device-clock.daysNotWhole` if `days` is no whole number of at most a century.
 */
export function setDeviceDateShift(store: ProjectStore, deviceId: string, days: number): string {
  if (!Number.isInteger(days) || Math.abs(days) > MOST_DAYS) throw E.daysNotWhole({ given: days });
  return store.updateDevice(deviceId, { dateShiftDays: days }).sessionId;
}

/**
 * Settle what the creation time in a device's recordings means: their start, their end, or (“auto”) what file names
 * and overlaps suggest. The time evidence read from the recordings is built anew from the stored metadata, and the
 * setting holds for everything collected from the device later.
 *
 * @returns The session id.
 */
export function setDeviceStampMeans(store: ProjectStore, deviceId: string, means: StampMeans): string {
  return store.transaction(() => {
    const { sessionId } = store.updateDevice(deviceId, { stampMeans: means });
    reapplyStored(store, deviceId);
    return sessionId;
  });
}

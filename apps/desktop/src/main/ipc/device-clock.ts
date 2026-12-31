/**
 * IPC calls for device clocks, part of syncing: reference clock, offset, date, reading of the timestamps, time zone,
 * reading the time evidence from the files anew and clearing the decisions on a device's files. The rules live in
 * `../time-evidence/device-clock.ts` and `../session/edits.ts`.
 */
import { existsSync } from "node:fs";
import type { StampMeaning } from "@feldspur/core";
import { applyReread, rereadChanges, rereadSource, type SourceFileMetadata } from "@feldspur/media";
import { handle } from "./handle.ts";
import { handleSessionChange } from "./undoable.ts";
import { setDeviceDateShift, setDeviceOffsetByHand, setDeviceStampMeaning } from "../time-evidence/device-clock.ts";
import { clearDeviceChecks } from "../time-evidence/decisions.ts";
import { changeWithDateFromMaterial } from "../time-evidence/material-date.ts";
import { getSessionView } from "../view/view.ts";
import { requireStore, requireStillOpen } from "../state.ts";
import { IPC, type FeldspurApi } from "../../shared/api.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { defineErrors, type ErrorsOf, defineInputError } from "@feldspur/core/errors";

const E = defineErrors("main/ipc/device-clock", {
  timeZoneUnknown: defineInputError<{ given: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DeviceClockIpcErrors = ErrorsOf<typeof E>;

/** Device clocks: reference clock, offset, time zone, reading the time evidence from the files anew. */
export function registerDeviceClockIpc(): void {
  handleSessionChange(
    IPC.setAsReferenceClock,
    "Referenzuhr gewählt",
    (store, deviceId: string) => store.setReferenceDevice(deviceId).sessionId,
  );
  handleSessionChange(
    IPC.setDeviceOffset,
    "Uhrabweichung geändert",
    (store, deviceId: string, offsetMs: number | null, dateShiftDays?: number) =>
      setDeviceOffsetByHand(store, deviceId, offsetMs, dateShiftDays),
  );
  handleSessionChange(
    IPC.setDeviceDateShift,
    "Datum der Geräteuhr berichtigt",
    (store, deviceId: string, days: number) => setDeviceDateShift(store, deviceId, days),
  );
  handleSessionChange(
    IPC.setDeviceStampMeaning,
    "Lesart der Zeitstempel geändert",
    (store, deviceId: string, stampMeaning: StampMeaning) => setDeviceStampMeaning(store, deviceId, stampMeaning),
  );
  handleSessionChange(
    IPC.setDeviceTimeZone,
    "Zeitzone geändert",
    (store, deviceId: string, timeZone: string | null) =>
      store.updateDevice(deviceId, { timeZone: requireKnownTimeZone(timeZone) }).sessionId,
  );
  handleSessionChange(
    IPC.setDeviceUTC,
    (store, deviceId: string, timestampsAreUTC: boolean) =>
      `Zeitstempel von ${store.getDevice(deviceId).label} als ${timestampsAreUTC ? "UTC" : "Ortszeit"} gelesen`,
    (store, deviceId: string, timestampsAreUTC: boolean) =>
      store.updateDevice(deviceId, { timestampsAreUTC }).sessionId,
  );
  handle(IPC.rereadDevice, (_event, deviceId: string) => rereadDevice(deviceId));
  handleSessionChange(
    IPC.clearDeviceChecks,
    (store, deviceId: string) => `${NOTIFYING_STEP.checksCleared}: ${store.getDevice(deviceId).label}`,
    (store, deviceId: string) => clearDeviceChecks(store, deviceId),
  );
}

/**
 * A time zone as typed, trimmed.
 *
 * @returns null for an empty one (the device's clock runs in the session's time zone).
 * @throws `timeZoneUnknown` for a name the system does not know.
 */
function requireKnownTimeZone(typedTimeZone: string | null): string | null {
  const timeZone = typedTimeZone?.trim() || null;
  if (!timeZone) return null;
  try {
    new Intl.DateTimeFormat("de", { timeZone });
  } catch {
    throw E.timeZoneUnknown({ given: timeZone });
  }
  return timeZone;
}

/**
 * Reads the time evidence of a device's files anew. First everything is read (takes time), then taken over in one
 * step, which can be undone; nothing is recorded if nothing changes.
 *
 * @returns The new view, how many evidence items changed, and the labels of the files that could not be read.
 */
async function rereadDevice(deviceId: string): ReturnType<FeldspurApi["rereadDevice"]> {
  const store = requireStore();
  const device = store.getDevice(deviceId);
  const sources = store.listSources(device.sessionId).filter((candidate) => candidate.deviceId === deviceId);
  const fileMetadataList: SourceFileMetadata[] = [];
  const missing: string[] = [];
  for (const source of sources) {
    if (!existsSync(source.originalPath)) {
      missing.push(source.label);
      continue;
    }
    try {
      fileMetadataList.push(await rereadSource(source));
    } catch {
      missing.push(source.label);
    }
  }
  requireStillOpen(store);
  // An empty step in the history helps nobody.
  const changed = rereadChanges(store, device.sessionId, fileMetadataList)
    ? store.history.record(`${NOTIFYING_STEP.evidenceReread}: ${device.label}`, () =>
        changeWithDateFromMaterial(store, device.sessionId, () =>
          applyReread(store, device.sessionId, fileMetadataList),
        ),
      )
    : 0;
  return { sessionView: getSessionView(store, device.sessionId), changed, missing };
}

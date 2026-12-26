/**
 * Maintain the devices of a session: merge two, take one out with all its files, name who carried it.
 *
 * Called from `ipc/sessions.ts` (channels `device:…`), operated via the menu on a device in the room “Material”. Every
 * device has its own clock with its own offset; merging puts the files of one under the offset of the other.
 */
import type { ProjectStore } from "@feldspur/core";
import { defineErrors, type ErrorsOf, defineInputError, defineStateError } from "@feldspur/core/errors";
import { removeSource } from "./sources.ts";

const E = defineErrors("main/devices", {
  mergeWithSelf: defineInputError(),
  devicesOtherSessions: defineStateError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DevicesErrors = ErrorsOf<typeof E>;

/**
 * Move all sources from fromId to intoId and delete fromId. The clock offset of intoId then applies to all; if fromId
 * was the reference, intoId becomes the reference.
 */
export function mergeDevices(store: ProjectStore, fromId: string, intoId: string): string {
  if (fromId === intoId) throw E.mergeWithSelf();
  const from = store.getDevice(fromId);
  const into = store.getDevice(intoId);
  if (from.sessionId !== into.sessionId) throw E.devicesOtherSessions();
  store.transaction(() => {
    for (const source of store.listSources(from.sessionId).filter((candidate) => candidate.deviceId === fromId)) {
      store.updateSource(source.id, { deviceId: intoId });
    }
    store.deleteDeviceIfEmpty(fromId);
    if (from.isReference) store.setReferenceDevice(intoId);
  });
  return from.sessionId;
}

/**
 * Take a device out of the session together with all its files; the original files stay where they are.
 *
 * @returns The session id.
 */
export function removeDevice(store: ProjectStore, deviceId: string): string {
  const device = store.getDevice(deviceId);
  store.transaction(() => {
    const own = store.listSources(device.sessionId).filter((source) => source.deviceId === deviceId);
    // Parts go with their page; removing the page first would leave them without one for a moment.
    for (const source of own.toSorted((a, b) => Number(Boolean(b.mainImageId)) - Number(Boolean(a.mainImageId)))) {
      removeSource(store, source.id);
    }
    // A device without files is not removed by its last file.
    store.deleteDeviceIfEmpty(deviceId);
  });
  return device.sessionId;
}

/**
 * Name the researcher who carried a device, or nobody (`null`).
 *
 * @returns The session id.
 * @throws `core/db.notFound` if the person does not exist.
 */
export function setDevicePerson(store: ProjectStore, deviceId: string, personId: string | null): string {
  if (personId) store.getPerson(personId);
  return store.updateDevice(deviceId, { personId }).sessionId;
}

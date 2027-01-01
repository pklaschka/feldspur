/**
 * Maintain the files of a session: take them out of it or put them under another device, one or several at once.
 *
 * Part of tidying up after collecting: called from `ipc/sessions.ts` (channels `source:…`), operated via the menu on a
 * file in the room “Material” (`src/renderer/rooms/material/fileRows/FileMenu.tsx`). The device matters because every device has
 * its own clock with its own offset: reassigning a source changes which offset applies to it. Devices themselves are
 * maintained in `devices.ts`, images as pages in `page-images.ts`, follow-up recordings in `follow-ups.ts`.
 */
import { contextKey, type ProjectStore, type Source } from "@feldspur/core";
import { defineErrors, type ErrorsOf, defineInputError, defineStateError } from "@feldspur/core/errors";
import { dropRefsTo } from "../context/index.ts";

const E = defineErrors("main/sources", {
  deviceOtherSession: defineStateError(),
  deviceNameMissing: defineInputError(),
  nothingChosen: defineInputError(),
  filesOtherSessions: defineStateError(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type SourcesErrors = ErrorsOf<typeof E>;

/** Remove a source from the project; the original file stays where it is. Returns the session id. */
export function removeSource(store: ProjectStore, sourceId: string): string {
  const source = store.getSource(sourceId);
  store.transaction(() => {
    // Entries lying only on this page go with it; references to them and to the source are dropped.
    const gone = store
      .listDiaryEntries(source.sessionId)
      .filter(
        (diaryEntry) => diaryEntry.frames.length && diaryEntry.frames.every((frame) => frame.sourceId === sourceId),
      )
      .map((diaryEntry) => contextKey.diaryEntry(diaryEntry.id));
    handOverPhotoStack(store, source);
    store.deleteSource(sourceId);
    dropRefsTo(store, source.sessionId, [contextKey.source(sourceId), ...gone]);
  });
  return source.sessionId;
}

/**
 * Assign a source to another device. target = device id, or { newLabel } for a new device. A device left empty
 * disappears; if it was the reference clock, the target device becomes the reference.
 */
export function moveSource(store: ProjectStore, sourceId: string, target: string | { newLabel: string }): string {
  const source = store.getSource(sourceId);
  const from = source.deviceId ? store.getDevice(source.deviceId) : null;
  store.transaction(() => {
    let deviceId: string;
    if (typeof target === "string") {
      const to = store.getDevice(target);
      if (to.sessionId !== source.sessionId) throw E.deviceOtherSession();
      deviceId = to.id;
    } else {
      const label = target.newLabel.trim();
      if (!label) throw E.deviceNameMissing();
      deviceId = store.addDevice({ sessionId: source.sessionId, label, matchKey: `manuell:${label}` }).id;
    }
    if (deviceId === source.deviceId) return;
    store.updateSource(sourceId, { deviceId });
    if (from && store.deleteDeviceIfEmpty(from.id) && from.isReference) store.setReferenceDevice(deviceId);
  });
  return source.sessionId;
}

/**
 * The session several chosen files belong to. One step acts on one session: files of several, or none at all, are
 * refused.
 */
export function getSessionOfSources(store: ProjectStore, sourceIds: readonly string[]): string {
  const sessions = new Set(sourceIds.map((id) => store.getSource(id).sessionId));
  if (sessions.size === 0) throw E.nothingChosen();
  if (sessions.size > 1) throw E.filesOtherSessions();
  return [...sessions][0]!;
}

/**
 * Take several files out of the session at once; the originals stay where they are. A further image of a page that
 * goes too is taken with its page.
 *
 * @returns The session id.
 */
export function removeSources(store: ProjectStore, sourceIds: readonly string[]): string {
  const sessionId = getSessionOfSources(store, sourceIds);
  store.transaction(() => {
    // Parts first: removing their page before them would leave them without one for a moment.
    const sources = sourceIds.map((id) => store.getSource(id));
    for (const source of sources.toSorted((a, b) => Number(Boolean(b.mainImageId)) - Number(Boolean(a.mainImageId)))) {
      removeSource(store, source.id);
    }
  });
  return sessionId;
}

/**
 * Put several files under another device at once. `target` is a device id, or `{ newLabel }` for one new device that
 * takes them all. Devices left empty disappear.
 *
 * @returns The session id.
 */
export function moveSources(
  store: ProjectStore,
  sourceIds: readonly string[],
  target: string | { newLabel: string },
): string {
  const sessionId = getSessionOfSources(store, sourceIds);
  store.transaction(() => {
    let to = target;
    for (const id of sourceIds) {
      moveSource(store, id, to);
      // The first file creates the new device; the others follow it there.
      if (typeof to !== "string") to = store.getSource(id).deviceId!;
    }
  });
  return sessionId;
}

/**
 * Before the photo on top of a stack is removed: the next image of the stack moves to the top and takes over the
 * description, so the others stay together and nothing written gets lost.
 */
function handOverPhotoStack(store: ProjectStore, mainImage: Source): void {
  if (mainImage.sourceKind !== "photo") return;
  const [nextImage, ...furtherImages] = store
    .listSources(mainImage.sessionId)
    .filter((source) => source.mainImageId === mainImage.id);
  if (!nextImage) return;
  store.updateSource(nextImage.id, { mainImageId: null, imageDescription: mainImage.imageDescription });
  for (const image of furtherImages) store.updateSource(image.id, { mainImageId: nextImage.id });
}

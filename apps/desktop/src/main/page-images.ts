/**
 * Images as pages: treat an image as a diary page or as a photo, and join further images of a page to its main image.
 *
 * Called from `ipc/sessions.ts` (channels `source:…`), operated via the menu on a file in the room “Material”.
 * Collecting judges by file name and camera EXIF, so photographed notebook pages often end up among the photos; this
 * is where that is put right.
 */
import type { Device, ProjectStore, Source } from "@feldspur/core";
import { guessDevice, getEvidenceFromExif, getEvidenceFromFilename, type ImageExif } from "@feldspur/media";
import { defineErrors, type ErrorsOf, input, state } from "@feldspur/core/errors";
import { IMAGE_KINDS, type ImageKind } from "../shared/api.ts";
import { getSessionOfSources } from "./sources.ts";

/** Whether `source` is an image, which can be switched between photo and diary page. */
const isImage = (source: Source) => Object.hasOwn(IMAGE_KINDS, source.kind);

const E = defineErrors("main/page-images", {
  partOfSelf: input(),
  imagesOtherSessions: state(),
  onlyImagesJoin: state(),
  onlyImagesSwitch: state(),
  kindFromMainPage: state(),
  hasDiaryEntries: state<{ label: string; count: number }>(),
  framedImageAsFurtherImage: state<{ label: string; count: number }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type PageImagesErrors = ErrorsOf<typeof E>;

/** How many diary entries have a frame on one of the images. */
const countDiaryEntriesOnImages = (store: ProjectStore, sessionId: string, imageIds: ReadonlySet<string>) =>
  store
    .listDiaryEntries(sessionId)
    .filter((diaryEntry) => diaryEntry.frames.some((frame) => imageIds.has(frame.sourceId))).length;

/**
 * Attach an image as a further part of a page to a main source (mainId), or detach it (null). If the image itself
 * already has parts, they move along to the new main source.
 *
 * An image with framed diary entries, on itself or on its parts, cannot be attached: the time axis shows only the main
 * image of a page, so the frames could no longer be seen or moved there.
 */
export function setPartOf(store: ProjectStore, sourceId: string, mainId: string | null): string {
  const source = store.getSource(sourceId);
  if (mainId === null) {
    store.updateSource(sourceId, { partOf: null });
    return source.sessionId;
  }
  if (mainId === sourceId) throw E.partOfSelf();
  let main = store.getSource(mainId);
  if (main.partOf) main = store.getSource(main.partOf);
  if (main.id === sourceId) throw E.partOfSelf();
  if (main.sessionId !== source.sessionId) throw E.imagesOtherSessions();
  if (!isImage(source) || !isImage(main)) {
    throw E.onlyImagesJoin();
  }
  const children = store.listSources(source.sessionId).filter((candidate) => candidate.partOf === sourceId);
  const diaryEntryCount = countDiaryEntriesOnImages(
    store,
    source.sessionId,
    new Set([sourceId, ...children.map((child) => child.id)]),
  );
  if (diaryEntryCount) throw E.framedImageAsFurtherImage({ label: source.label, count: diaryEntryCount });
  store.transaction(() => {
    for (const child of children) {
      store.updateSource(child.id, { partOf: main.id });
    }
    // If the kind changes (photo to diary page), the short label changes too: F-… becomes T-…
    const label = source.kind === main.kind ? source.label : store.nextLabel(source.sessionId, main.kind);
    store.updateSource(sourceId, { partOf: main.id, kind: main.kind, deviceId: main.deviceId, label });
    if (source.deviceId && source.deviceId !== main.deviceId) store.deleteDeviceIfEmpty(source.deviceId);
  });
  return source.sessionId;
}

/**
 * Treat an image as a diary page or as a photo. The assessment during collecting depends on the file name and camera
 * EXIF; photographed notebook pages therefore often end up among the photos. New short label; further images of the
 * page follow. The device is chosen as during collecting: diary for pages, for photos by model or file name family. A
 * device left empty disappears. Time evidence is kept (a diary page is still positioned only by the noted-at times of
 * its entries); if a new photo lacks some, it comes from EXIF and file names.
 */
export function setSourceKind(store: ProjectStore, sourceId: string, kind: ImageKind): string {
  const source = store.getSource(sourceId);
  if (!isImage(source)) throw E.onlyImagesSwitch();
  if (source.partOf) throw E.kindFromMainPage();
  if (source.kind === kind) return source.sessionId;
  const parts = store.listSources(source.sessionId).filter((candidate) => candidate.partOf === sourceId);
  if (kind === "photo") {
    const ids = new Set([sourceId, ...parts.map((part) => part.id)]);
    const diaryEntryCountOnPage = countDiaryEntriesOnImages(store, source.sessionId, ids);
    if (diaryEntryCountOnPage) {
      throw E.hasDiaryEntries({ label: source.label, count: diaryEntryCountOnPage });
    }
  }
  store.transaction(() => {
    const from = source.deviceId ? store.getDevice(source.deviceId) : null;
    const to = chooseTargetDevice(store, source, kind, from);
    for (const movedSource of [source, ...parts]) {
      store.updateSource(movedSource.id, { kind, label: store.nextLabel(source.sessionId, kind), deviceId: to.id });
      if (
        kind === "photo" &&
        !store.listEvidence(source.sessionId).some((evidence) => evidence.sourceId === movedSource.id)
      ) {
        const exif = (movedSource.metadata.exif ?? null) as ImageExif | null;
        for (const draft of [...getEvidenceFromExif(exif), ...getEvidenceFromFilename(movedSource.fileName)]) {
          store.addEvidence({ ...draft, sourceId: movedSource.id });
        }
      }
    }
    for (const id of new Set([source.deviceId, ...parts.map((part) => part.deviceId)])) {
      if (!id || id === to.id) continue;
      const wasReference = id === from?.id && from.isReference;
      if (store.deleteDeviceIfEmpty(id) && wasReference && kind === "photo") store.setReferenceDevice(to.id);
    }
  });
  return source.sessionId;
}

/** Device for a reclassified image: an existing matching device, otherwise a new one as during collecting. */
function chooseTargetDevice(store: ProjectStore, source: Source, kind: ImageKind, from: Device | null): Device {
  const exif = (source.metadata.exif ?? null) as ImageExif | null;
  const guess = guessDevice(source.fileName, kind, exif, null);
  const devices = store.listDevices(source.sessionId);
  const sources = store.listSources(source.sessionId);
  const holdsOnlyDiary = (device: Device) => {
    const own = sources.filter(
      (candidate) => candidate.deviceId === device.id && candidate.id !== source.id && candidate.partOf !== source.id,
    );
    return own.length > 0 && own.every((ownSource) => ownSource.kind === "diary");
  };
  const found =
    devices.find((candidateDevice) => candidateDevice.matchKey === guess.key) ??
    (kind === "diary" ? devices.find(holdsOnlyDiary) : undefined);
  if (found) return found;
  return store.addDevice({
    sessionId: source.sessionId,
    label: guess.label,
    matchKey: guess.key,
    personId: from?.personId ?? null,
  });
}

/**
 * Treat several images as diary pages or as photos at once (`setSourceKind`). Further images of a page follow their
 * page and are skipped when chosen along with it.
 *
 * @returns The session id.
 */
export function setSourcesKind(store: ProjectStore, sourceIds: readonly string[], kind: ImageKind): string {
  const sessionId = getSessionOfSources(store, sourceIds);
  store.transaction(() => {
    for (const id of sourceIds) {
      if (!store.getSource(id).partOf) setSourceKind(store, id, kind);
    }
  });
  return sessionId;
}

/** Say in words what an image shows (= „Bildbeschreibung“); spaces around the text go, empty removes it. */
export function setImageDescription(store: ProjectStore, sourceId: string, imageDescription: string): string {
  return store.updateSource(sourceId, { imageDescription: imageDescription.trim() }).sessionId;
}
